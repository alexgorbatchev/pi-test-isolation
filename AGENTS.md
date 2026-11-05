---
created_on: 2026-11-05 11:03
last_modified: 2026-11-05 11:03
status: current
---

# pi-test-isolation

Bun package providing isolated home/cache environments and process lifecycle supervision for Pi extension tests.

## Commands

- Setup: `just setup` (Bun 1.4.0+, just, Linux or macOS).
- Full verification: `just check`.
- Behavioral tests: `just test`; focused tests: `just test src/__tests__/runIsolated.test.ts`.
- Format: `just fmt`; read-only formatting: `just fmt-check`.
- Run command: `just run -- bun --no-env-file test`.
- Agent command: `just run-ai --help`.

## Lifecycle contracts

- Set the isolated environment before spawning. A preload validates it; changing `process.env.HOME` inside the test process does not change Bun's cached platform home.
- Own one `.tmp/pi-test-*` directory and one detached process group per run. Keep the allowlist explicit; personal credentials and runtime-injection variables must not reach the child.
- Await one group shutdown operation. Treat only `ESRCH` as absence; unexpected signaling/probe errors and a group still present after KILL are failures.
- Remove owned scratch only after termination is established. Preserve the run directory on shutdown failure, report its path, and preserve both execution and cleanup errors when both fail.
- Keep interruption handlers active through setup and cleanup. Repeated interruption must not terminate cleanup halfway through.
- Keep executable startup behind `import.meta.main`; importing source modules must not launch commands. The test coverage preload loads all source modules to include uncalled code.

## Verification

- Executable behavior changes require meaningful behavioral tests. `just test` enforces at least 90% line and function coverage for each non-test source file, including uncalled exports loaded by `src/__tests__/coveragePreload.ts`. This is stricter than the package-wide 90% requirement. Tests and test helpers are excluded; `scripts/` directories are outside source coverage.
- Preserve coverage thresholds and source inclusion. Reproduce prerequisite failures and fix their causes; do not suppress failures or make token test edits.
- Exercise real HUP/INT/TERM, timeout, forced termination, orphan descendants, missing commands, and failed-shutdown evidence retention. Keep fixtures inside the test process's isolated `TMPDIR` and preserve unrelated scratch.
- Update `skills/pi-test-isolation/SKILL.md` and its `last_modified` timestamp with every public command, argument, option, default, environment, output, or side-effect change. Keep command/skill drift tests passing.
- CI runs `just check` on Linux and macOS with frozen dependencies. Task recipes live in `justfile`, not a parallel package-script table.

## Distribution and boundaries

- Distribute this package through GitHub tags or commit pins. Keep `private: true`; never publish it to npm.
- Publish required GitHub tags after checks pass under the workspace's standing publication authorization. Consumer dependencies must pin a tag or commit.
- Never delete other sessions' scratch or alter personal Pi/npm configuration during verification.
- Persist only standing project instructions here, updating the applicable rule in place. Keep task history, progress, and handoffs outside `AGENTS.md`.
