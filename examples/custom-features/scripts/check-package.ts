/**
 * Packs `@timeline/core` as it would be published, installs it out of the repository, then compiles and
 * tests the features of this example there: nothing is resolved by the workspace.
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const HERE = resolve(import.meta.dirname, "..");
const CORE = resolve(HERE, "../../packages/timeline-core");

const consumer = mkdtempSync(join(tmpdir(), "timeline-consumer-"));
const modules = join(consumer, "node_modules");

/**
 * @param name - A dependency.
 * @param from - The package that has it.
 */
const link = (name: string, from: string): void => {
  const target = join(modules, name);

  mkdirSync(dirname(target), { recursive: true });
  symlinkSync(join(from, "node_modules", name), target);
};

/**
 * @param command - A command.
 * @param args - Its arguments.
 * @param cwd - Where to run it.
 */
const run = (command: string, args: readonly string[], cwd = consumer): void => {
  execFileSync(command, args, { cwd, stdio: "inherit" });
};

try {
  const archive = join(consumer, "core.tgz");
  const core = join(modules, "@timeline/core");
  run("pnpm", ["pack", "--out", archive], CORE);
  mkdirSync(core, { recursive: true });
  run("tar", ["-xzf", archive, "-C", core, "--strip-components=1"]);

  for (const name of ["@tanstack/store", "@standard-schema/spec"]) link(name, CORE);
  for (const name of ["vitest", "typescript", "@types/node"]) link(name, HERE);
  for (const folder of ["src", "test"]) {
    cpSync(join(HERE, folder), join(consumer, folder), { recursive: true });
  }

  writeFileSync(join(consumer, "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(
    join(consumer, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2023",
        lib: ["ES2023"],
        module: "nodenext",
        strict: true,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        skipLibCheck: false,
        allowImportingTsExtensions: true,
        noEmit: true,
        types: ["node"],
      },
      include: ["src"],
    }),
  );

  run(join(modules, "typescript/bin/tsc"), ["-p", "."]);
  run("node", [join(modules, "vitest/vitest.mjs"), "run", "--environment", "node"]);
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
