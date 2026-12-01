/**
 * Copies every built-in feature, integration and preset out of `@timeline/core`, importing the rest from
 * its public entry points: the copies compile, and pass the package's own tests of features, only if
 * they have no privilege another package lacks.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const SOURCE = resolve(import.meta.dirname, "../../../packages/timeline-core/src");
const OUTPUT = resolve(import.meta.dirname, "../externalized");

/** Folders copied; what they import from each other stays relative. */
const ROOTS = ["features", "integrations"];

/**
 * @param code - Code of the package.
 * @returns The code, importing the kernel and the time utilities as any package does.
 */
const externalize = (code: string): string =>
  code
    .replaceAll(/from "(\.\.?\/)+core\/index\.ts"/g, 'from "@timeline/core/kernel"')
    .replaceAll(/from "(\.\.?\/)+time\/index\.ts"/g, 'from "@timeline/core"');

/**
 * @param file - A file of the package, by its path in it.
 */
const copy = (file: string): void => {
  const output = join(OUTPUT, file);

  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, externalize(readFileSync(join(SOURCE, file), "utf8")));
};

rmSync(OUTPUT, { recursive: true, force: true });

for (const root of ROOTS) {
  const entries = readdirSync(join(SOURCE, root), { recursive: true, encoding: "utf8" });

  for (const entry of entries) {
    if (entry.endsWith(".ts")) copy(join(root, entry));
  }
}

copy("presets.ts");
copy("index.ts");
