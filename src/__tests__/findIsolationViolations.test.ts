import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createIsolatedEnvironment } from "../createIsolatedEnvironment";
import { assertIsolation } from "../assertIsolation";
import { findIsolationViolations } from "../findIsolationViolations";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "guard-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("accepts an isolated environment and platform home", async () => {
  const env = createIsolatedEnvironment(root, { PATH: "/fixture/bin", HOME: "/personal/home", SECRET: "fixture" });
  expect(env.PATH).toBe("/fixture/bin");
  expect(env.SECRET).toBeUndefined();
  expect(await findIsolationViolations(env, env.HOME)).toEqual([]);
  await expect(assertIsolation(env, env.HOME)).resolves.toBeUndefined();
});

test.each([{}, { PI_TEST_ISOLATION_ROOT: "relative" }])("rejects missing or relative roots", async (env) => {
  expect(await findIsolationViolations(env)).toEqual(["PI_TEST_ISOLATION_ROOT"]);
});

test("rejects a nonexistent root", async () => {
  expect(await findIsolationViolations({ PI_TEST_ISOLATION_ROOT: path.join(root, "absent") })).toEqual([
    "PI_TEST_ISOLATION_ROOT",
  ]);
  await expect(assertIsolation({})).rejects.toThrow(
    "Run tests through pi-test-isolation. Not isolated: PI_TEST_ISOLATION_ROOT",
  );
});

test("rejects a file as the root", async () => {
  const file = path.join(root, "file");
  await Bun.write(file, "fixture");
  expect(await findIsolationViolations({ PI_TEST_ISOLATION_ROOT: file })).toEqual(["PI_TEST_ISOLATION_ROOT"]);
});

test.each([
  "HOME",
  "PI_CODING_AGENT_DIR",
  "PI_CODING_AGENT_SESSION_DIR",
  "npm_config_cache",
  "npm_config_prefix",
  "npm_config_userconfig",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  "XDG_DATA_HOME",
  "XDG_STATE_HOME",
  "TMPDIR",
  "TMP",
  "TEMP",
  "NODE_COMPILE_CACHE",
  "PI_OFFLINE",
])("rejects an escaped %s", async (name) => {
  const env = createIsolatedEnvironment(root, {});
  const home = env.HOME;
  env[name] = "/personal/path";
  expect(await findIsolationViolations(env, home)).toContain(name);
});

test("rejects a platform home that differs from the child environment", async () => {
  expect(await findIsolationViolations(createIsolatedEnvironment(root, {}), "/personal/home")).toEqual([
    "os.homedir()",
  ]);
});
