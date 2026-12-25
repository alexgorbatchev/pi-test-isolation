import type { IGroupSystem } from "./types";

const nativeSystem: IGroupSystem = {
  signal: (groupId, signal) => {
    process.kill(-groupId, signal);
  },
  now: () => performance.now(),
  sleep: (milliseconds) => Bun.sleep(milliseconds),
};

async function signalGroup(
  groupId: number,
  signal: NodeJS.Signals | 0,
  graceMs: number,
  system: IGroupSystem,
): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    try {
      system.signal(groupId, signal);
      return true;
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error)) throw error;
      if (error.code === "ESRCH") return false;
      if (error.code !== "EPERM" || attempt > 0) throw error;
      // macOS can return EPERM while the last process in a group is being reaped.
      await system.sleep(Math.min(50, graceMs));
    }
  }
}

async function waitForExit(groupId: number, graceMs: number, system: IGroupSystem): Promise<boolean> {
  const deadline = system.now() + graceMs;
  while (await signalGroup(groupId, 0, graceMs, system)) {
    const remaining = deadline - system.now();
    if (remaining <= 0) return false;
    await system.sleep(Math.min(50, remaining));
  }
  return true;
}

async function stop(groupId: number, graceMs: number, system: IGroupSystem): Promise<void> {
  if (!(await signalGroup(groupId, "SIGTERM", graceMs, system))) return;
  if (await waitForExit(groupId, graceMs, system)) return;
  if (!(await signalGroup(groupId, "SIGKILL", graceMs, system))) return;
  if (!(await waitForExit(groupId, graceMs, system))) {
    throw new Error(`Process group ${groupId} did not exit after SIGKILL`);
  }
}

export function createProcessGroupStopper(
  groupId: number,
  graceMs: number,
  system: IGroupSystem = nativeSystem,
): () => Promise<void> {
  let stopping: Promise<void> | undefined;
  return () => {
    stopping ??= stop(groupId, graceMs, system);
    return stopping;
  };
}
