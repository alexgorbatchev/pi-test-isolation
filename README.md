`@alexgorbatchev/pi-test-isolation` runs Pi extension tests with disposable home, session, package, and cache directories. It provides a command and Bun preload guard so tests cannot accidentally use the developer's Pi configuration or provider credentials.

# What It Does

- **Private test environment:** Creates one `.tmp/pi-test-*` directory per invocation and passes only allowlisted environment variables to the command.
- **Bounded shutdown:** Stops the command's process group on completion, cancellation, or timeout, including descendants left behind by an exited parent.
- **Owned cleanup:** Removes its own directory after shutdown succeeds and preserves other sessions' scratch data.
- **Failure evidence:** Retains the run directory and reports an error when process termination cannot be established.

# How It Works

- Run the test command through the installed `pi-test-isolation` executable.
- The command starts with isolated home and cache paths before Bun initializes its runtime.
- The preload checks those paths before tests execute.
- The supervisor waits for the process group to stop, then removes the run directory.

# How it Really Works

- Each invocation uses the current project's `.tmp/`, with private Pi agent and session directories, npm prefix/cache/config, XDG config/cache/data/state, temporary files, and Node compile cache. It creates `.tmp/` when absent and removes that parent only if it created it and it remains empty.
- `PI_OFFLINE=1` is set. The inherited allowlist is `PATH`, `USER`, `LOGNAME`, `LANG`, `LC_ALL`, `LC_CTYPE`, `TZ`, `TERM`, `COLORTERM`, `NO_COLOR`, `FORCE_COLOR`, and `CI`. Provider credentials and runtime-injection variables are omitted.
- The default timeout is ten minutes. HUP, INT, TERM, and timeout initiate group shutdown with TERM; surviving members receive KILL after five seconds. The supervisor then waits up to another five seconds to establish disappearance. Repeated cancellation does not interrupt cleanup.
- The command inherits stdin, stdout, and stderr. The supervisor returns the command's status, `124` for timeout, or `129`/`130`/`143` for HUP/INT/TERM. Startup and cleanup errors produce status `1` and an `ERR:` diagnostic. Agent mode (`AGENT=1`, `true`, or `yes`, case-insensitive) changes help formatting.
- This is environment and process isolation, not a filesystem or network sandbox. Tests can still write explicit paths or use network access; descendants that deliberately create a new process session are outside the owned group. An uncatchable KILL of the supervisor cannot run cleanup.
- Importing the main package does not change the environment. Importing its preload validates the startup environment and throws if isolation is missing. Separate concurrent runs own separate directories; an interrupt received by a process using the API cancels all of that process's active runs.

# Prerequisites

- [Bun](https://bun.sh/) 1.4.0 or newer on Linux or macOS.

# Installation

Install the GitHub package pinned to a commit (this one is version 1.0.0):

```sh
bun add --dev github:alexgorbatchev/pi-test-isolation#21c151fce1a58da85ecdb1aafc87e14cdc672cb1
```

The package is distributed from GitHub and is never published to npm. Its runtime dependencies are installed by Bun from their configured registry.

# Quick Start

Configure the consuming project's `bunfig.toml`:

```toml
env = false

[test]
preload = ["@alexgorbatchev/pi-test-isolation/preload"]
```

Run its tests:

```sh
bun run pi-test-isolation -- bun --no-env-file test
```

`env = false` and `--no-env-file` prevent Bun from loading personal `.env` settings after the supervisor has constructed the isolated environment. Running `bun test` directly fails the preload check.

For programmatic use:

```ts
import { runIsolated } from "@alexgorbatchev/pi-test-isolation";

process.exitCode = await runIsolated({
  command: process.execPath,
  args: ["--no-env-file", "test"],
  cwd: process.cwd(),
  env: process.env,
});
```

# API

| Export                    | Signature                                                            | Description                                                                                |
| :------------------------ | :------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `runIsolated`             | `(options: IRunOptions) => Promise<number>`                          | Runs a command and returns its status after cleanup; rejects on startup or cleanup failure |
| `findIsolationViolations` | `(env: NodeJS.ProcessEnv, actualHome?: string) => Promise<string[]>` | Returns invalid isolation fields; defaults to the platform home directory                  |
| `IRunOptions`             | Type                                                                 | Required `command`, `args`, `cwd`, and `env`; optional `timeoutMs` and `graceMs`           |

# Options & Flags

| Flag             | Short | Default  | Description                                               |
| :--------------- | :---- | :------- | :-------------------------------------------------------- |
| `--timeout <ms>` | —     | `600000` | Positive integer maximum command duration in milliseconds |
| `--grace <ms>`   | —     | `5000`   | Positive integer wait after each termination signal       |
| `--version`      | `-V`  | —        | Print the package version                                 |
| `--help`         | `-h`  | —        | Print command help                                        |

Place supervisor flags before `--`; the executable and following arguments are passed literally without a shell. `pi-test-isolation skill` prints the agent skill installation command and reference URL. `pi-test-isolation skill --help` prints its help.

# License

[MIT](LICENSE) © 2026 Alex Gorbatchev.
