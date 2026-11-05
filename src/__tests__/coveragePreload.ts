import { Glob } from "bun";
import path from "node:path";

// Load every first-party module so uncalled exports are included in Bun coverage.
// Executable entrypoints must keep process startup behind import.meta.main.
for await (const file of new Glob("**/*.ts").scan(path.resolve(import.meta.dir, ".."))) {
  if (!file.startsWith("__tests__/") && !file.endsWith(".d.ts")) {
    await import(path.resolve(import.meta.dir, "..", file));
  }
}
