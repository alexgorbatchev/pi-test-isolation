import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runIsolated } from "../runIsolated";
import type { IRunOptions } from "../types";
import { waitForFile } from "./helpers";

let project: string;
let options: IRunOptions;

beforeEach(async () => {
  project = await mkdtemp(path.join(tmpdir(), "isolation-project-"));
  options = {
    command: process.execPath,
    args: ["--no-env-file", "-e", "process.exit(0)"],
    cwd: project,
    env: process.env,
  };
});

afterEach(async () => {
  await rm(project, { recursive: true, force: true });
});

test.each([0, 7])("returns child exit %i and removes only its own scratch", async (code) => {
  await mkdir(path.join(project, ".tmp", "other-session"), { recursive: true });
  await Bun.write(path.join(project, ".tmp", "other-session", "keep"), "developer data");
  options.args = [
    "--no-env-file",
    "-e",
    `await Bun.write(process.env.TMPDIR + '/output', 'owned'); process.exit(${code})`,
  ];
  expect(await runIsolated(options)).toBe(code);
  expect(await readdir(path.join(project, ".tmp"))).toEqual(["other-session"]);
  expect(await Bun.file(path.join(project, ".tmp", "other-session", "keep")).text()).toBe("developer data");
});

test("child starts with private home and caches and no inherited provider secret", async () => {
  options.env = { ...process.env, PROVIDER_API_KEY: "fixture-only", NODE_OPTIONS: "--bad-option" };
  options.args = [
    "--no-env-file",
    "-e",
    `
    import { homedir } from 'node:os';
    await Bun.write('observed.json', JSON.stringify({
      secret: process.env.PROVIDER_API_KEY ?? null,
      nodeOptions: process.env.NODE_OPTIONS ?? null,
      offline: process.env.PI_OFFLINE,
      homeMatches: homedir() === process.env.HOME,
      ownedHome: process.env.HOME.startsWith(process.cwd() + '/.tmp/pi-test-'),
    }));
  `,
  ];
  expect(await runIsolated(options)).toBe(0);
  const observed: unknown = await Bun.file(path.join(project, "observed.json")).json();
  expect(observed).toEqual({ secret: null, nodeOptions: null, offline: "1", homeMatches: true, ownedHome: true });
  expect(await readdir(project)).toEqual(["observed.json"]);
});

test("a missing command still removes owned scratch", async () => {
  await expect(runIsolated({ ...options, command: path.join(project, "missing-command") })).rejects.toBeInstanceOf(
    Error,
  );
  expect(await readdir(project)).toEqual([]);
});

test("new scratch created by another session prevents removal of the shared parent", async () => {
  options.args = ["--no-env-file", "-e", "await Bun.write('.tmp/other-session/keep', 'developer data')"];
  expect(await runIsolated(options)).toBe(0);
  expect(await readdir(path.join(project, ".tmp"))).toEqual(["other-session"]);
  expect(await Bun.file(path.join(project, ".tmp", "other-session", "keep")).text()).toBe("developer data");
});

test.each([0, -1, 1.5, Number.NaN])("invalid duration %s creates no artifacts", async (timeoutMs) => {
  await expect(runIsolated({ ...options, timeoutMs })).rejects.toThrow(
    "Timeout and grace period must be positive integer milliseconds",
  );
  expect(await readdir(project)).toEqual([]);
});

test("timeout allows child cleanup before removing its run directory", async () => {
  options.args = [
    "--no-env-file",
    "-e",
    `
    process.on('SIGTERM', async () => { await Bun.write('stopped', 'graceful'); process.exit(0); });
    setInterval(() => {}, 1000);
  `,
  ];
  expect(await runIsolated({ ...options, timeoutMs: 200, graceMs: 500 })).toBe(124);
  expect(await Bun.file(path.join(project, "stopped")).text()).toBe("graceful");
  expect(await readdir(project)).toEqual(["stopped"]);
});

test("cancellation waits for the same graceful shutdown and ignores repeated interruption", async () => {
  options.args = [
    "--no-env-file",
    "-e",
    `
    process.on('SIGTERM', async () => { await Bun.sleep(40); await Bun.write('stopped', 'graceful'); process.exit(0); });
    await Bun.write('ready', 'ready'); setInterval(() => {}, 1000);
  `,
  ];
  const running = runIsolated({ ...options, graceMs: 500 });
  await waitForFile(path.join(project, "ready"));
  process.emit("SIGTERM");
  process.emit("SIGINT");
  expect(await running).toBe(143);
  expect(await Bun.file(path.join(project, "stopped")).text()).toBe("graceful");
  expect((await readdir(project)).sort()).toEqual(["ready", "stopped"]);
});

test("startup cancellation removes scratch without launching a child", async () => {
  options.args = ["--no-env-file", "-e", "await Bun.write('should-not-start', 'started')"];
  const running = runIsolated(options);
  process.emit("SIGHUP");
  expect(await running).toBe(129);
  expect(await readdir(project)).toEqual([]);
});

test("startup failure removes installed signal handlers", async () => {
  const listeners = process.listenerCount("SIGTERM");
  await expect(runIsolated({ ...options, cwd: path.join(project, "absent") })).rejects.toMatchObject({
    code: "ENOENT",
  });
  expect(process.listenerCount("SIGTERM")).toBe(listeners);
  expect(await readdir(project)).toEqual([]);
});

test("a child ignoring termination is killed before scratch removal", async () => {
  options.args = ["--no-env-file", "-e", "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"];
  expect(await runIsolated({ ...options, timeoutMs: 200, graceMs: 100 })).toBe(124);
  expect(await readdir(project)).toEqual([]);
});

test("failed termination preserves the run directory and reports failure", async () => {
  options.args = ["--no-env-file", "-e", `await Bun.write(process.env.TMPDIR + '/evidence', 'keep me')`];
  const stop = mock(() => Promise.reject(new Error("cannot establish termination")));
  await expect(runIsolated(options, { createStopper: () => stop })).rejects.toMatchObject({
    cause: { message: "cannot establish termination" },
  });
  const [run] = await readdir(path.join(project, ".tmp"));
  assert(run !== undefined);
  expect(await Bun.file(path.join(project, ".tmp", run, "tmp", "evidence")).text()).toBe("keep me");
});
