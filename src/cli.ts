#!/usr/bin/env bun
import { CommanderError } from "commander";
import { homedir } from "node:os";
import { createCommand } from "./createCommand";
import { formatError } from "./formatError";
import { runIsolated } from "./runIsolated";

export async function main(args: string[]): Promise<number> {
  let result = 0;
  try {
    await createCommand({
      cwd: process.cwd(),
      env: process.env,
      writeOut: (text) => {
        process.stdout.write(text);
      },
      writeErr: (text) => {
        process.stderr.write(text);
      },
      writeSkill: async (text) => {
        await Bun.write(Bun.stdout, text);
      },
      run: runIsolated,
      setExitCode: (code) => {
        result = code;
      },
    }).parseAsync(args, { from: "user" });
    return result;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode;
    await Bun.write(Bun.stderr, `ERR: ${formatError(error, homedir())}\n`);
    return 1;
  }
}

if (import.meta.main) {
  process.stdout.on("error", process.exit.bind(process, 1));
  process.stderr.on("error", process.exit.bind(process, 1));
  process.exit(await main(process.argv.slice(2)));
}
