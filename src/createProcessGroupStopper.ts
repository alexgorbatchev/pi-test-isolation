import type { IGroupSystem } from "./types";

const nativeSystem: IGroupSystem = {
  signal: (groupId, signal) => {
    process.kill(-groupId, signal);
  },
  now: () => performance.now(),
  sleep: (milliseconds) => Bun.sleep(milliseconds),
};

function signalGroup(groupId: number, signal: NodeJS.Signals | 0, system: IGroupSystem): boolean {
  try {
    system.signal(groupId, signal);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ESRCH") return false;
    throw error;
  }
}

async function waitForExit(groupId: number, graceMs: number, system: IGroupSystem): Promise<boolean> {
  const deadline = system.now() + graceMs;
  while (signalGroup(groupId, 0, system)) {
    const remaining = deadline - system.now();
    if (remaining <= 0) return false;
    await system.sleep(Math.min(50, remaining));
  }
  return true;
}

async function stop(groupId: number, graceMs: number, system: IGroupSystem): Promise<void> {
  if (!signalGroup(groupId, "SIGTERM", system)) return;
  if (await waitForExit(groupId, graceMs, system)) return;
  if (!signalGroup(groupId, "SIGKILL", system)) return;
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
