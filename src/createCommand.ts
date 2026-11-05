import { Command, InvalidArgumentError } from "commander";
import type { ICliContext, ICliOptions } from "./types";

const skillText = `Install the pi-test-isolation skill using the Skills CLI:

  npx skills add alexgorbatchev/pi-test-isolation --skill pi-test-isolation

Skill:

  https://github.com/alexgorbatchev/pi-test-isolation/tree/main/skills/pi-test-isolation
`;

function milliseconds(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new InvalidArgumentError("Expected positive integer milliseconds.");
  }
  return parsed;
}

export function createCommand(context: ICliContext): Command {
  const isAgent = ["1", "true", "yes"].includes(context.env.AGENT?.trim().toLowerCase() ?? "");
  const command = new Command()
    .name("pi-test-isolation")
    .usage("[options] -- <executable> [args...]")
    .description("Run Pi tests with temporary home and caches; stop child processes before cleanup.")
    .version("1.0.0")
    .argument("[command]", "Executable to run in the current project")
    .argument("[args...]", "Arguments passed unchanged to the executable")
    .option("--timeout <ms>", "Maximum command duration in milliseconds", milliseconds, 600_000)
    .option("--grace <ms>", "Wait after each termination signal in milliseconds", milliseconds, 5000)
    .passThroughOptions()
    .configureOutput({ writeOut: context.writeOut, writeErr: context.writeErr })
    .exitOverride();
  command.configureHelp({
    helpWidth: Number(context.env.COLUMNS) || process.stdout.columns || 80,
    minWidthToWrap: 10,
    subcommandTerm: (subcommand) => `${isAgent ? "*" : "╰─"} ${subcommand.name()}`,
  });
  if (isAgent) {
    command.configureHelp({
      helpWidth: Number.MAX_SAFE_INTEGER,
      formatItem: (term, _width, description) => `${term}: ${description}`,
      formatItemList: (heading, items) => [heading, ...items.map((item) => `* ${item}`)],
    });
    command.addHelpText(
      "beforeAll",
      "ALERT: Agents must read `AGENT=1 pi-test-isolation skill` before using this tool.",
    );
  }
  command
    .command("skill")
    .description("Print the agent skill installation command and reference")
    .action(async () => {
      await context.writeSkill(skillText);
    });
  command.action(async (executable: string | undefined, args: string[], options: ICliOptions) => {
    if (executable === undefined) {
      command.error("Provide an executable after --, for example: -- bun --no-env-file test");
      return;
    }
    const exitCode = await context.run({
      command: executable,
      args,
      cwd: context.cwd,
      env: context.env,
      timeoutMs: options.timeout,
      graceMs: options.grace,
    });
    context.setExitCode(exitCode);
  });
  return command;
}
