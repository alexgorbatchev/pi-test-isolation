import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { constants, tmpdir } from "node:os";
import path from "node:path";
import { waitForFile } from "./helpers";

const cli = path.resolve(import.meta.dir, "../cli.ts");
const preload = path.resolve(import.meta.dir, "../preload.ts");
let project: string;
beforeEach(async () => {
  project = await mkdtemp(path.join(tmpdir(), "cli-project-"));
});
afterEach(async () => {
  await rm(project, { recursive: true, force: true });
});

test.each(["SIGHUP", "SIGINT", "SIGTERM"] as const)(
  "the executable waits for child cleanup after %s",
  async (signal) => {
    const childCode = `
    process.on('SIGTERM', async () => { await Bun.sleep(50); await Bun.write('stopped', 'graceful'); process.exit(0); });
    await Bun.write('ready', 'ready'); setInterval(() => {}, 1000);
  `;
    const child = Bun.spawn(
      [
        process.execPath,
        "--no-env-file",
        cli,
        "--grace",
        "500",
        "--timeout",
        "2000",
        "--",
        process.execPath,
        "--no-env-file",
        "-e",
        childCode,
      ],
      { cwd: project, stdout: "pipe", stderr: "pipe" },
    );
    try {
      await waitForFile(path.join(project, "ready"));
      child.kill(signal);
      expect(await child.exited).toBe(128 + constants.signals[signal]);
      expect(await Bun.file(path.join(project, "stopped")).text()).toBe("graceful");
      expect((await readdir(project)).sort()).toEqual(["ready", "stopped"]);
      expect(await new Response(child.stderr).text()).toBe("");
    } finally {
      child.kill("SIGTERM");
      await child.exited;
    }
  },
);

test("the executable reports missing commands without scratch residue", async () => {
  const child = Bun.spawn([process.execPath, "--no-env-file", cli, "--", "missing-isolation-fixture-command"], {
    cwd: project,
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toContain("ERR:");
  expect(await readdir(project)).toEqual([]);
});

test("preload rejects a command started outside the isolation supervisor", async () => {
  const child = Bun.spawn([process.execPath, "--no-env-file", "--preload", preload, "-e", "process.exit(0)"], {
    cwd: project,
    env: { PATH: process.env.PATH },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toContain(
    "Run tests through pi-test-isolation. Not isolated: PI_TEST_ISOLATION_ROOT",
  );
});

test("cleanup also stops a descendant left behind by the exited command", async () => {
  await mkdir(path.join(project, ".tmp", "other-session"), { recursive: true });
  const descendantCode = `
    process.on('SIGTERM', async () => { await Bun.write('descendant-stopped', 'stopped'); process.exit(0); });
    await Bun.write('descendant-ready', String(process.pid)); setInterval(() => {}, 1000);
  `;
  const commandCode = `
    const child = Bun.spawn([process.execPath, '--no-env-file', '-e', ${JSON.stringify(descendantCode)}], {stdin:'ignore',stdout:'ignore',stderr:'ignore'});
    while (!(await Bun.file('descendant-ready').exists())) await Bun.sleep(5);
    child.unref();
  `;
  const child = Bun.spawn(
    [
      process.execPath,
      "--no-env-file",
      cli,
      "--grace",
      "500",
      "--timeout",
      "2000",
      "--",
      process.execPath,
      "--no-env-file",
      "-e",
      commandCode,
    ],
    { cwd: project, stdout: "pipe", stderr: "pipe" },
  );
  expect(await child.exited).toBe(0);
  expect(await Bun.file(path.join(project, "descendant-stopped")).text()).toBe("stopped");
  expect(await readdir(path.join(project, ".tmp"))).toEqual(["other-session"]);
  expect(await new Response(child.stderr).text()).toBe("");
});
