import { stat } from "node:fs/promises";
import path from "node:path";
import { homedir } from "node:os";
import { createIsolatedEnvironment } from "./createIsolatedEnvironment";

export async function findIsolationViolations(
  env: NodeJS.ProcessEnv,
  actualHome: string = homedir(),
): Promise<string[]> {
  const root = env.PI_TEST_ISOLATION_ROOT;
  if (root === undefined || !path.isAbsolute(root)) return ["PI_TEST_ISOLATION_ROOT"];
  try {
    if (!(await stat(root)).isDirectory()) return ["PI_TEST_ISOLATION_ROOT"];
  } catch {
    return ["PI_TEST_ISOLATION_ROOT"];
  }
  const expected = createIsolatedEnvironment(root, {});
  const violations = Object.keys(expected).filter((name) => env[name] !== expected[name]);
  if (actualHome !== env.HOME) violations.push("os.homedir()");
  return violations;
}
