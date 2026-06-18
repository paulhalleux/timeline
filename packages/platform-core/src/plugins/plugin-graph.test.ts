import { describe, expect, test } from "bun:test";

import { buildPluginActivationOrder } from "./plugin-graph";
import {
  DuplicatePluginIdError,
  MissingPluginDependencyError,
  PluginDependencyCycleError,
} from "./plugin-errors";
import { pluginSetup, type AnyPluginDefinition } from "./plugin-types";

const definition = (id: string, dependencies: AnyPluginDefinition[] = []): AnyPluginDefinition =>
  ({
    id,
    dependencies,
    [pluginSetup]: () => ({ expose: undefined }),
  }) as AnyPluginDefinition;

describe("plugin graph", () => {
  test("sorts dependencies first and preserves input order among ready nodes", () => {
    const base = definition("base");
    const left = definition("left", [base]);
    const right = definition("right", [base]);
    const final = definition("final", [left, right]);

    expect(
      buildPluginActivationOrder([final, right, left, base]).map((plugin) => plugin.id),
    ).toEqual(["base", "right", "left", "final"]);
  });

  test("rejects duplicate identifiers before activation", () => {
    expect(() => buildPluginActivationOrder([definition("same"), definition("same")])).toThrow(
      DuplicatePluginIdError,
    );
  });

  test("reports the installed path to a transitive missing dependency", () => {
    const missing = definition("missing");
    const middle = definition("middle", [missing]);
    const root = definition("root", [middle]);

    try {
      buildPluginActivationOrder([root, middle]);
      throw new Error("Expected graph validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(MissingPluginDependencyError);
      expect((error as MissingPluginDependencyError).path).toEqual(["root", "middle", "missing"]);
    }
  });

  test("reports the exact closed path for dependency cycles", () => {
    const a = definition("a");
    const b = definition("b");
    const c = definition("c");
    (a.dependencies as AnyPluginDefinition[]).push(b);
    (b.dependencies as AnyPluginDefinition[]).push(c);
    (c.dependencies as AnyPluginDefinition[]).push(a);

    try {
      buildPluginActivationOrder([a, b, c]);
      throw new Error("Expected graph validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(PluginDependencyCycleError);
      expect((error as PluginDependencyCycleError).path).toEqual(["a", "b", "c", "a"]);
    }
  });
});
