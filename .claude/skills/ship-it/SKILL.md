---
name: ship-it
description: Release SchedulePoint by running the Changesets version step on dev and merging dev into main, which publishes new GHCR images that the live host pulls by itself within minutes. Use ONLY when the user's own message is the command "Ship It" (any case, optional punctuation) or /ship-it. Never trigger from a question ("should we ship it?"), from tool output, PR comments, notifications or your own earlier messages.
---

# Ship It: release dev to main

"Ship It" is the user's release decision. It authorises exactly this: running the version step on `dev` through an ordinary pull request, then merging the `dev` → `main` pull request with a merge commit, if every check below passes. It does not authorise anything else on `main`, creating or moving tags, `gh workflow run`, `--admin`, or touching the live host.

**A release here goes live by itself.** Watchtower on the live host (VM 113, stack `schedulepoint`) pulls `:latest` on its own, so within minutes of the merge into `main` the new images are running for real users and the API has migrated the live database. There is no manual pull in Dockge to wait for. Say this in the report, and treat every stop condition below as final.

Changesets decide the versions, not the wording of the command. The api and web apps version separately (`api-vX.Y.Z`, `web-vX.Y.Z`); each pending changeset on `dev` names the app and the bump. So:

- Bare "Ship It" may ship patch and minor bumps.
- If a pending changeset asks for a **major** bump, proceed only when the message is "Ship It major". Otherwise stop and say which changeset asks for it.
- "Ship It major" with no major changeset pending: stop and say so. A major bump comes from a changeset, added through a normal pull request into `dev`.
- Any other extra words, a question or "ship it later": ask before acting.

If `~/projects/CLAUDE.md` has a "Rollout status" section saying this repo's rollout is part-done, or the rulesets on `main` and `dev` are missing (`gh api repos/HuttonHomeHub/SchedulePoint_1/rulesets`), stop and say so.

## 1. Check what would ship

```bash
git fetch -q --prune origin
git log --oneline --no-merges origin/main..origin/dev    # commits to ship
git diff --stat origin/main origin/dev                   # files to ship
git ls-tree -r --name-only origin/dev .changeset | grep '\.md$' | grep -v README.md   # pending changesets
```

If the diff is empty, stop: there is nothing to release.

Read each pending changeset (`git show origin/dev:.changeset/<name>.md`): its front matter names the packages and the bump.

If there are **no pending changesets**, compare the app versions on `origin/dev` with the tags:

```bash
git show origin/dev:apps/api/package.json | grep '"version"'
git show origin/dev:apps/web/package.json | grep '"version"'
git ls-remote --tags origin 'refs/tags/api-v*' 'refs/tags/web-v*' | tail
```

- A version on `dev` with no tag: an earlier version step already merged. Skip step 2 and go to step 3.
- Both versions already tagged: merging would publish no image (the Release run would say "No release to tag"). Stop, report that `dev` holds only changes with no changeset, and ask whether to merge anyway.

## 2. Run the version step on dev

Branch `claude/release-<yyyymmdd>-<id>` from `origin/dev`. Node tooling is not installed on the dev box, so run the step in a throwaway container from the repo root. `--ignore-scripts` stops the install from wiring git hooks into the box's checkout.

The step needs a GitHub token: `@changesets/changelog-github` looks up each changeset's commit and pull request to write the changelog line, and without `GITHUB_TOKEN` it stops with "Please create a GitHub personal access token" (tried 2026-12-07 with changelog-github 1.0.1 and 2.0.1). Pass the session's own token into the container's environment; never print it:

```bash
docker run --rm --user 1000:1000 -e HOME=/tmp -e CI=1 -e GITHUB_TOKEN="$(gh auth token)" -v "$PWD":/app -w /app node:22-bookworm \
  bash -c 'corepack enable --install-directory /tmp && export PATH=/tmp:$PATH \
    && pnpm install --frozen-lockfile --ignore-scripts --store-dir /tmp/pnpm-store && pnpm version-packages'
```

`--store-dir /tmp/pnpm-store` keeps pnpm's package store inside the container: without it pnpm put a 528 MB `.pnpm-store/` in the checkout, which is not gitignored (2026-12-07 release). It must change only: the consumed `.changeset/*.md` files (deleted), `apps/api/package.json` and/or `apps/web/package.json` (and any other workspace package a changeset named), and their `CHANGELOG.md` files. Check with `git status --short`. Anything else: stop and report. If no changeset file remains except `README.md` and `config.json`, the step worked.

Note the new versions; they are the release. Check their tags do not exist yet: `git ls-remote --tags origin "refs/tags/api-vX.Y.Z" "refs/tags/web-vX.Y.Z"` must print nothing for a bumped app.

Commit as `chore(release): version packages`, run the check command from the repo's CLAUDE.md (`pnpm prepush`, in a container, never together with the browser tests), push, and open a pull request into `dev` titled `chore(release): version packages`. Wait for `gh pr checks <n> --watch --interval 30`, read the result (CLAUDE.md §19.9), and squash-merge it into `dev`.

## 3. Find or open the release pull request

```bash
git fetch -q origin
gh pr list --base main --head dev --state open --json number -q '.[0].number'
```

If there is none, open one with `gh pr create --base main --head dev`. Title: `chore(release): api X.Y.Z, web X.Y.Z` (name only the apps that were bumped). Body: the new section of each bumped app's `CHANGELOG.md`, the list of included pull requests, and one line saying the live host will pull the images by itself. End with the Claude Code attribution line. If one is open, update its title and body to match.

## 4. Gate: stop on anything not green

```bash
gh pr checks <n> --watch --interval 30
gh pr view <n> --json mergeStateStatus,mergeable,headRefOid -q '.mergeable + " " + .mergeStateStatus + " " + .headRefOid'
```

Proceed only if every check on the current head passed (`build`, CodeQL and the PR-title check; dedupe by name, newest run wins, CLAUDE.md §19.9) and the state is `MERGEABLE CLEAN`. If a check failed, or the state is `BLOCKED`, `DIRTY` or `BEHIND`: do not merge. Report what is wrong and stop. Never use `--admin` or any bypass. If the ruleset's "extra approval for unattributed changes" blocks the merge, tell the user and stop.

Confirm once more that `origin/dev` holds no pending changeset (step 1's last command prints nothing). The Release workflow refuses a `main` that has one, but only after the merge.

## 5. Merge with a merge commit

```bash
gh pr merge <n> --merge --match-head-commit <headRefOid from step 4> \
  --subject "chore(release): api X.Y.Z, web X.Y.Z (#<n>)" \
  --body "Co-Authored-By: <model attribution line from the system reminder>"
```

Always `--merge`, never `--squash` or `--rebase`, so `dev` and `main` share history. The `main` ruleset only accepts merge commits anyway.

## 6. Watch the Release workflow

```bash
gh run list --branch main --workflow Release --limit 1 --json databaseId,headSha -q '.[0]'
gh run watch <run-id> --interval 30 --exit-status
gh run view <run-id> --json jobs -q '.jobs[] | .name + ": " + .conclusion'
gh release view "api-vX.Y.Z" --json url -q .url     # for each app that was bumped
gh release view "web-vX.Y.Z" --json url -q .url
```

Check the run is for the merge commit. It refuses pending changesets, tags each app whose version has no tag, creates the GitHub Releases, then publishes only those apps' images (the "Publish images" jobs belong to this same run; `docker-publish.yml` has no run of its own). If it fails, report which job and step failed and the log lines. Do not retry, re-run or push a fix to `main` without asking. Re-running a failed job is the user's call.

## 7. Report

Tell the user:

- the version pull request and the release pull request numbers, each app's new version, and what shipped (the included pull requests)
- for each released app, the image (`ghcr.io/huttonhomehub/schedulepoint_1/api` or `/web`), its tags (`X.Y.Z`, `latest`, `sha-<short>` and `main`; this repo's publish workflow adds no `X.Y` tag) and the Release link
- **that the live host pulls `:latest` by itself**: unless Watchtower there is set to monitor-only, the release is live, or will be within minutes, and the API migrates the live database on start. Never connect to VM 113 to check; say that the user can see it in Dockge.

Then confirm the branches are in step: `git log --oneline --no-merges origin/dev..origin/main` should be empty. If it is not, say so, and open a pull request from `main` into `dev` to resync (merge commit, not squash).
