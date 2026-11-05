import { mkdir, mkdtemp, realpath, rm, rmdir } from "node:fs/promises";
import { constants } from "node:os";
import path from "node:path";
import { createIsolatedEnvironment } from "./createIsolatedEnvironment";
import { createProcessGroupStopper } from "./createProcessGroupStopper";
import type { IRunOptions, IRunSystem } from "./types";

const nativeSystem: IRunSystem = { createStopper: createProcessGroupStopper };
const signals = ["SIGHUP", "SIGINT", "SIGTERM"] as const;

export async function runIsolated(options: IRunOptions, system: IRunSystem = nativeSystem): Promise<number> {
  if (process.platform === "win32") throw new Error("Pi test isolation requires Linux or macOS process groups");
  const timeoutMs = options.timeoutMs ?? 600_000;
  const graceMs = options.graceMs ?? 5000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || !Number.isSafeInteger(graceMs) || graceMs <= 0) {
    throw new Error("Timeout and grace period must be positive integer milliseconds");
  }
  let scratch: string | undefined;
  let createdScratch: string | undefined;
  let root: string | undefined;
  let stopGroup: (() => Promise<void>) | undefined;
  let exitCode: number | undefined;
  let result = 0;
  let failure: { error: unknown } | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const { promise: interrupted, resolve: interrupt } = Promise.withResolvers<number>();
  const handlers = signals.map((signal) => {
    const handler = () => {
      exitCode ??= 128 + constants.signals[signal];
      interrupt(exitCode);
    };
    return { signal, handler };
  });
  for (const { signal, handler } of handlers) process.on(signal, handler);
  timeout = setTimeout(() => {
    exitCode ??= 124;
    interrupt(exitCode);
  }, timeoutMs);
  try {
    const cwd = await realpath(options.cwd);
    scratch = path.join(cwd, ".tmp");
    createdScratch = await mkdir(scratch, { recursive: true });
    root = await mkdtemp(path.join(scratch, "pi-test-"));
    const env = createIsolatedEnvironment(root, options.env);
    const runRoot = root;
    const directories = Object.entries(createIsolatedEnvironment(root, {}))
      .filter(([name, value]) => value.startsWith(runRoot + path.sep) && name !== "npm_config_userconfig")
      .map(([, value]) => value);
    await Promise.all(directories.map((directory) => mkdir(directory, { recursive: true })));
    if (exitCode === undefined) {
      const child = Bun.spawn([options.command, ...options.args], {
        cwd,
        env,
        detached: true,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
      });
      stopGroup = system.createStopper(child.pid, graceMs);
      result = await Promise.race([child.exited, interrupted]);
    }
  } catch (error) {
    failure = { error };
  }
  clearTimeout(timeout);
  try {
    try {
      await stopGroup?.();
    } catch (error) {
      throw new Error(`Shutdown failed; retained run directory ${root}`, { cause: error });
    }
    if (root !== undefined) await rm(root, { recursive: true });
    if (createdScratch !== undefined && scratch !== undefined) {
      try {
        await rmdir(scratch);
      } catch (error) {
        if (!(error instanceof Error && "code" in error && (error.code === "ENOTEMPTY" || error.code === "EEXIST")))
          throw error;
      }
    }
  } catch (error) {
    if (failure !== undefined)
      throw new AggregateError([failure.error, error], "Command and cleanup both failed", { cause: error });
    throw error;
  } finally {
    for (const { signal, handler } of handlers) process.off(signal, handler);
  }
  if (failure !== undefined) throw failure.error;
  return exitCode ?? result;
}
