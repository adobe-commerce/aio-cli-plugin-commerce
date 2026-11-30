import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import process from "node:process";

// UPSTREAM: tsdown fails when its entry glob matches no file, and the facade has no commands yet.
if (globSync("src/commands/**/*.ts").length === 0) {
  process.stdout.write("No commands in src/commands, nothing to build.\n");
} else {
  const { status } = spawnSync("vp", ["pack"], { stdio: "inherit" });

  process.exitCode = status ?? 1;
}
