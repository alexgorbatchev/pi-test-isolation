import { expect, test } from "bun:test";
import { main } from "../cli";

test.each([["--version"], ["skill"], ["--help"]])("main completes metadata commands", async (argument) => {
  expect(await main([argument])).toBe(0);
});

test("main returns argument errors", async () => {
  expect(await main([])).toBe(1);
});

test("main returns the child status", async () => {
  expect(await main(["--", process.execPath, "--no-env-file", "-e", "process.exit(7)"])).toBe(7);
});

test("main reports command failures", async () => {
  expect(await main(["--", "missing-pi-isolation-command-fixture"])).toBe(1);
});
