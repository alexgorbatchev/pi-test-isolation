import type { IGroupSystem } from "../types";

export function missingGroup(): never {
  throw Object.assign(new Error("No such process"), { code: "ESRCH" });
}

export function deniedSignal(): never {
  throw Object.assign(new Error("Operation not permitted"), { code: "EPERM" });
}

export function groupSystem(signal: IGroupSystem["signal"]): IGroupSystem {
  let now = 0;
  return {
    signal,
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
    },
  };
}

export async function waitForFile(file: string): Promise<void> {
  const deadline = performance.now() + 3000;
  while (!(await Bun.file(file).exists())) {
    if (performance.now() > deadline) throw new Error(`Fixture did not create ${file}`);
    await Bun.sleep(10);
  }
}
