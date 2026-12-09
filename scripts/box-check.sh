#!/usr/bin/env bash
#
# The local checks on the owner's development box (CT 109), in a throwaway container, with turbo's
# task cache kept between runs in one named Docker volume.
#
# CT 109 has Docker and no Node tooling, 3 GB of memory, and a shared rule that a check container
# writes only to gitignored paths, its own /tmp, or this project's one turbo-cache volume
# (`~/projects/CLAUDE.md`, "Checks"). Measured 2026-12-09: typecheck of all workspaces 62 s cold
# and 5 s after a one-line web edit with the cache; API unit tests 42 s cold and 1 s when only web
# changed. A pnpm store cache saves ~5 s a run, so the store stays in the container's /tmp.
#
# Usage (on the box, from anywhere):
#   scripts/box-check.sh          # the full run, before every push: `pnpm prepush` minus web lint
#   scripts/box-check.sh --quick  # lint, typecheck and test for the workspaces changed since
#                                 # origin/dev and their dependents (turbo --filter=...[origin/dev])
#   scripts/box-check.sh --shell  # the same prepared container, interactive
#
# The full run is `scripts/prepush.sh`'s sequence with one exception: `@repo/web` lint runs out of
# Node heap in 3 GB (even at --max-old-space-size=1800), so it is skipped here and CI is its first
# real run. Say so in the pull request. Everything else, including every root check:* gate, runs.
#
# The cache volume (`schedulepoint-turbo-cache`) holds turbo task outputs only. It is safe to
# delete at any time (`docker volume rm schedulepoint-turbo-cache`); the next run is cold.
#
# The repository is mounted read-only and copied inside (tracked and untracked-not-ignored files,
# plus .git, so uncommitted edits are checked and the gates can diff against origin/*). Nothing is
# written to the working tree: `git status` stays clean.
set -euo pipefail

MODE=full
case "${1:-}" in
  "") ;;
  --quick) MODE=quick ;;
  --shell) MODE=shell ;;
  *) echo "usage: $0 [--quick|--shell]" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${BOX_CHECK_IMAGE:-node:22-bookworm}"
VOLUME="${BOX_CHECK_VOLUME:-schedulepoint-turbo-cache}"

git -C "$ROOT" fetch -q origin dev main || echo "warning: git fetch failed; comparing with the last fetched origin/dev" >&2

TTY=()
[ "$MODE" = shell ] && TTY=(-it)

exec docker run --rm ${TTY[@]+"${TTY[@]}"} \
  --name "schedulepoint-check-$$" \
  -v "$ROOT:/src:ro" \
  -v "$VOLUME:/turbo-cache" \
  -e TURBO_CACHE_DIR=/turbo-cache \
  -e TURBO_TELEMETRY_DISABLED=1 \
  -e npm_config_store_dir=/tmp/pnpm-store \
  -e NODE_OPTIONS=--max-old-space-size=1800 \
  -e MODE="$MODE" \
  -w /work \
  "$IMAGE" bash -euo pipefail -c '
    git config --global --add safe.directory "*"
    mkdir -p /work
    cp -a /src/.git /work/.git
    (cd /src && git ls-files -z -co --exclude-standard) | (cd /src && tar --null -T - -cf -) | tar -xf -
    corepack enable >/dev/null 2>&1
    echo "== install"; pnpm install --frozen-lockfile --ignore-scripts --reporter=silent
    echo "== prisma generate"; pnpm --filter @repo/api prisma:generate >/dev/null
    echo "== build packages"; pnpm exec turbo run build --filter="./packages/*" --concurrency=1 --output-logs=errors-only
    t() { local s=$SECONDS rc=0; "$@" || rc=$?; echo "   ($((SECONDS - s)) s)"; return $rc; }
    case "$MODE" in
      quick)
        echo "== quick: workspaces changed since origin/dev and their dependents"
        t pnpm exec turbo run typecheck test --filter="...[origin/dev]" --concurrency=1 --output-logs=errors-only
        t pnpm exec turbo run lint --filter="...[origin/dev]" --filter="!@repo/web" --concurrency=1 --output-logs=errors-only
        echo "Quick re-check passed. Run scripts/box-check.sh (full) before pushing; web lint runs only on CI."
        ;;
      full)
        rc=0
        echo "== lint (all but @repo/web)"; t pnpm exec turbo run lint --filter="!@repo/web" --concurrency=1 --output-logs=errors-only || rc=1
        echo "== typecheck"; t pnpm exec turbo run typecheck --concurrency=1 --output-logs=errors-only || rc=1
        echo "== test"; t pnpm exec turbo run test --concurrency=1 --output-logs=errors-only || rc=1
        echo "== check:* gates"; t bash scripts/prepush.sh --checks || rc=1
        [ $rc -eq 0 ] && echo "Box check passed (web lint skipped: CI runs it)." || echo "Box check FAILED."
        exit $rc
        ;;
      shell) exec bash ;;
    esac
  '
