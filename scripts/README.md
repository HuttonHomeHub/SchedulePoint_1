# scripts/

Repository automation and developer-convenience scripts. Keep scripts:

- **POSIX-friendly** (`#!/usr/bin/env bash`, `set -euo pipefail`),
- **idempotent** — safe to run more than once,
- **documented** — a header comment explaining purpose and usage.

| Script                    | Purpose                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| `setup.sh`                | Bootstrap local development (deps, `.env`, local Postgres).                                            |
| `backup-restore-check.sh` | Prove a backup of the e2e database restores identically (ADR-0192); run through `e2e-local.sh backup`. |
| `box-check.sh`            | The local checks on the owner's development box (CT 109): Docker only, turbo cache kept in a volume.   |

Prefer adding cross-cutting commands as `package.json` scripts (run via
Turborepo) so they are discoverable and cached; reserve this directory for
shell glue that doesn't fit the Node task runner.
