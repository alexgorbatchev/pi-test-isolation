import { expect, test } from "bun:test";
import { formatError } from "../formatError";

test.each([
  ["/home/dev", "~"],
  ["retained /home/dev/project/.tmp/run", "retained ~/project/.tmp/run"],
  ["/home/developer/project", "/home/developer/project"],
  ["/outside/project", "/outside/project"],
  ["/backup/home/dev/project", "/backup/home/dev/project"],
  ["open '/home/dev'", "open '~'"],
])("formats error path %s", (message, expected) => {
  expect(formatError(new Error(message), "/home/dev")).toBe(expected);
});

test("home characters are literal rather than regular-expression syntax", () => {
  expect(formatError("/home/a.b/file /home/axb/file", "/home/a.b")).toBe("~/file /home/axb/file");
});

test("includes nested causes without repeating cycles", () => {
  const error = new Error("outer", { cause: new Error("inner") });
  expect(formatError(error, "/home/dev")).toBe("outer: inner");
  error.cause = error;
  expect(formatError(error, "/home/dev")).toBe("outer");
  expect(formatError(7, "/home/dev")).toBe("7");
});
