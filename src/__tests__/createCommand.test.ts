import { expect, mock, test } from "bun:test";
import assert from "node:assert/strict";
import { Help } from "commander";
import path from "node:path";
import { createCommand } from "../createCommand";
import type { ICliContext } from "../types";

function createContext(agent = "0") {
  return {
    cwd: "/fixture/project",
    env: { AGENT: agent },
    writeOut: mock<ICliContext["writeOut"]>(() => {}),
    writeErr: mock<ICliContext["writeErr"]>(() => {}),
    writeSkill: mock<ICliContext["writeSkill"]>(async () => {}),
    run: mock<ICliContext["run"]>(async () => 7),
    setExitCode: mock<ICliContext["setExitCode"]>(() => {}),
  };
}

const skillOutput =
  "Install the pi-test-isolation skill using the Skills CLI:\n\n  npx skills add alexgorbatchev/pi-test-isolation --skill pi-test-isolation\n\nSkill:\n\n  https://github.com/alexgorbatchev/pi-test-isolation/tree/main/skills/pi-test-isolation\n";

test.each(["0", "1"])("skill output is exact in mode %s", async (agent) => {
  const context = createContext(agent);
  await createCommand(context).parseAsync(["skill"], { from: "user" });
  expect(context.writeSkill.mock.calls).toEqual([[skillOutput]]);
  expect(context.run).not.toHaveBeenCalled();
});

test.each(["extra", "--unknown"])("skill rejects unsupported input %s", async (argument) => {
  const context = createContext();
  await expect(createCommand(context).parseAsync(["skill", argument], { from: "user" })).rejects.toMatchObject({
    exitCode: 1,
  });
  expect(context.writeSkill).not.toHaveBeenCalled();
});

test("skill propagates write failure", async () => {
  const context = createContext();
  context.writeSkill.mockRejectedValue(new Error("broken output"));
  await expect(createCommand(context).parseAsync(["skill"], { from: "user" })).rejects.toThrow("broken output");
});

test.each(["1", " TRUE ", "yes"])("all help paths start with the agent alert in mode %s", async (agent) => {
  const context = createContext(agent);
  await expect(createCommand(context).parseAsync(["--help"], { from: "user" })).rejects.toMatchObject({ exitCode: 0 });
  expect(
    context.writeOut.mock.calls
      .flat()
      .join("")
      .startsWith("ALERT: Agents must read `AGENT=1 pi-test-isolation skill` before using this tool.\n"),
  ).toBe(true);
  context.writeOut.mockClear();
  await expect(createCommand(context).parseAsync(["skill", "--help"], { from: "user" })).rejects.toMatchObject({
    exitCode: 0,
  });
  expect(
    context.writeOut.mock.calls
      .flat()
      .join("")
      .startsWith("ALERT: Agents must read `AGENT=1 pi-test-isolation skill` before using this tool.\n"),
  ).toBe(true);
});

test("human help has the command tree without an agent alert", async () => {
  const context = createContext();
  await expect(createCommand(context).parseAsync(["--help"], { from: "user" })).rejects.toMatchObject({ exitCode: 0 });
  const output = context.writeOut.mock.calls.flat().join("");
  expect(output).toContain("╰─ skill");
  expect(output).not.toContain("ALERT:");
});

test("forwards child arguments literally and returns the exit status", async () => {
  const context = createContext();
  await createCommand(context).parseAsync(
    ["--timeout", "123", "--grace", "45", "--", "bun", "--flag", "space value", "$HOME"],
    { from: "user" },
  );
  expect(context.run.mock.calls).toEqual([
    [
      {
        command: "bun",
        args: ["--flag", "space value", "$HOME"],
        cwd: context.cwd,
        env: context.env,
        timeoutMs: 123,
        graceMs: 45,
      },
    ],
  ]);
  expect(context.setExitCode.mock.calls).toEqual([[7]]);
});

test("default timing applies when no override is supplied", async () => {
  const context = createContext();
  await createCommand(context).parseAsync(["--", "bun"], { from: "user" });
  expect(context.run.mock.calls).toEqual([
    [{ command: "bun", args: [], cwd: context.cwd, env: context.env, timeoutMs: 600000, graceMs: 5000 }],
  ]);
});

test.each(["0", "-1", "1.5", "NaN", "Infinity"])("rejects invalid duration %s before running", async (value) => {
  const context = createContext();
  await expect(
    createCommand(context).parseAsync(["--timeout", value, "--", "bun"], { from: "user" }),
  ).rejects.toMatchObject({ exitCode: 1 });
  expect(context.run).not.toHaveBeenCalled();
});

test("missing executable reports an actionable error", async () => {
  const context = createContext();
  await expect(createCommand(context).parseAsync([], { from: "user" })).rejects.toMatchObject({ exitCode: 1 });
  expect(context.writeErr.mock.calls.flat().join("")).toContain("Provide an executable after --");
});

test("version output remains raw in agent mode", async () => {
  const context = createContext("1");
  await expect(createCommand(context).parseAsync(["--version"], { from: "user" })).rejects.toMatchObject({
    exitCode: 0,
  });
  expect(context.writeOut.mock.calls).toEqual([["1.0.0\n"]]);
});

test("human descriptions wrap and agent help stays compact and complete", async () => {
  const human = createContext("0");
  const agent = createContext("1");
  Object.assign(human.env, { COLUMNS: "60" });
  Object.assign(agent.env, { COLUMNS: "20" });
  await expect(createCommand(human).parseAsync(["--help"], { from: "user" })).rejects.toMatchObject({ exitCode: 0 });
  await expect(createCommand(agent).parseAsync(["--help"], { from: "user" })).rejects.toMatchObject({ exitCode: 0 });
  const humanOutput = human.writeOut.mock.calls.flat().join("");
  const agentOutput = agent.writeOut.mock.calls.flat().join("");
  expect(humanOutput).toContain("Arguments passed unchanged to the\n");
  expect(agentOutput).toContain("* --timeout <ms>: Maximum command duration in milliseconds (default: 600000)");
  expect(agentOutput).not.toMatch(/^ +/m);
});

test("skill installation output resolves to a skill matching the live interface", async () => {
  const context = createContext();
  const command = createCommand(context);
  await command.parseAsync(["skill"], { from: "user" });
  const output = context.writeSkill.mock.calls.flat().join("");
  const match = output.match(/--skill ([a-z-]+)\n/);
  assert(match?.[1] !== undefined);
  const skillName = match[1];
  expect(output).toContain(`/tree/main/skills/${skillName}\n`);
  const skill = await Bun.file(path.resolve(import.meta.dir, "../../skills", skillName, "SKILL.md")).text();
  const frontmatter = skill.match(/^---\n([\s\S]+?)\n---/);
  assert(frontmatter?.[1] !== undefined);
  const metadata: unknown = Bun.YAML.parse(frontmatter[1]);
  expect(metadata).toMatchObject({ name: skillName });
  const helper = new Help();
  for (const current of [command, ...helper.visibleCommands(command)]) {
    expect(skill).toContain(current.name());
    for (const option of helper.visibleOptions(current)) {
      expect(skill).toContain(`\`${option.flags}\``);
    }
    for (const argument of helper.visibleArguments(current)) {
      expect(skill).toContain(argument.name());
    }
  }
  for (const option of command.options.filter((option) => option.defaultValue !== undefined)) {
    const row = skill.split("\n").find((line) => line.includes(`| \`${option.flags}\``));
    assert(row !== undefined);
    expect(
      row
        .split("|")
        .map((cell) => cell.trim())
        .slice(1, 4),
    ).toEqual([`\`${option.flags}\``, "positive integer milliseconds", `\`${String(option.defaultValue)}\``]);
  }
});
