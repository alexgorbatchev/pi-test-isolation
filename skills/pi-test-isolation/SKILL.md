---
name: pi-test-isolation
description: Use when running Pi extension tests through the pi-test-isolation command or diagnosing its isolation and shutdown failures.
author: alexgorbatchev
metadata:
  created_on: 2026-11-05 11:03
  last_modified: 2026-12-16 05:06
  status: current
---

Run from the consuming project's root with Bun 1.4.0+ on Linux or macOS. `pi-test-isolation [options] -- <command> [args...]` runs the executable literally in the current project:

```sh
bun run pi-test-isolation -- bun --no-env-file test
bun run pi-test-isolation --timeout 120000 --grace 5000 -- bun --no-env-file test src/example.test.ts
```

Configure the consumer's `bunfig.toml` with top-level `env = false` and `[test]` preload `@alexgorbatchev/pi-test-isolation/preload`. The preload fails tests that run without isolation; run them through the supervisor.

| Flag             | Type                          | Default  | Meaning                               |
| :--------------- | :---------------------------- | :------- | :------------------------------------ |
| `--timeout <ms>` | positive integer milliseconds | `600000` | Maximum command duration              |
| `--grace <ms>`   | positive integer milliseconds | `5000`   | Wait after TERM, and again after KILL |
| `-V, --version`  | boolean                       | `false`  | Print version and exit                |
| `-h, --help`     | boolean                       | `false`  | Print help for the selected command   |

`pi-test-isolation skill` prints the Skills CLI install command and this skill's URL. `AGENT=1` gives compact, unwrapped help.

## Environment and effects

Each run creates `.tmp/pi-test-*` under the current project and points `HOME`, `PI_CODING_AGENT_DIR`, `PI_CODING_AGENT_SESSION_DIR`, `npm_config_prefix`, `npm_config_cache`, `npm_config_userconfig`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`, `TMPDIR`, `TMP`, `TEMP` and `NODE_COMPILE_CACHE` into it. `PI_TEST_ISOLATION_ROOT` names that root and `PI_OFFLINE=1` is set.

The child inherits only `PATH`, `USER`, `LOGNAME`, `LANG`, `LC_ALL`, `LC_CTYPE`, `TZ`, `TERM`, `COLORTERM`, `NO_COLOR`, `FORCE_COLOR` and `CI`, so provider credentials do not reach it. It gets stdin, stdout and stderr directly.

The supervisor runs the child in a new process group and stops remaining members after it exits. HUP, INT, TERM and timeout send TERM, then KILL after the grace interval. Cleanup removes only the run directory and an empty `.tmp/` it created.

This isolates environment and processes only: filesystem and network stay available, descendants that start their own session escape the group, and a KILL of the supervisor leaves its scratch behind.

## Results and recovery

- The supervisor adds no output on success; its errors go to stderr prefixed `ERR:`.
- The command's exit status passes through; `124` means timeout, `129` HUP, `130` INT, `143` TERM. Invalid arguments, startup errors or cleanup failures return `1`.
- On failed shutdown, keep the reported run directory, record the diagnostic and command, and investigate the remaining process group before removing evidence.
- On an unsupported runtime or platform, run the tests on a supported host.

## Contributing fixes

When you verify a bug in this tool or a mismatch between this skill and the tool, fix it in
<https://github.com/alexgorbatchev/pi-test-isolation> with a regression test that fails without the fix, and open a
pull request. Use a minimal sanitized reproduction; keep raw logs, transcripts, credentials, private
endpoints and caller data out of the pull request.
