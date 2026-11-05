import { homedir } from "node:os";
import { findIsolationViolations } from "./findIsolationViolations";

export async function assertIsolation(
  env: NodeJS.ProcessEnv = process.env,
  actualHome: string = homedir(),
): Promise<void> {
  const violations = await findIsolationViolations(env, actualHome);
  if (violations.length > 0) {
    throw new Error(`Run tests through pi-test-isolation. Not isolated: ${violations.join(", ")}`);
  }
}
