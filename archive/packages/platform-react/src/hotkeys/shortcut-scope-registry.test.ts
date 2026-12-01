import { describe, expect, test } from "bun:test";
import { createElementShortcutScope } from "@ptl/platform-core";

import { createShortcutScopeRegistry } from "./shortcut-scope-registry";

describe("shortcut scope registry", () => {
  test("registers idempotently, rejects duplicate roots, and cleans up", () => {
    const registry = createShortcutScopeRegistry();
    const scope = createElementShortcutScope("editor");
    const first = {} as HTMLElement;
    const second = {} as HTMLElement;
    let updates = 0;
    const unsubscribe = registry.subscribe(() => {
      updates += 1;
    });

    const cleanup = registry.register(scope, first);
    expect(registry.getElement(scope)).toBe(first);
    expect(() => registry.register(scope, second)).toThrow(
      'Shortcut scope "editor" already has a mounted root',
    );
    cleanup();
    expect(registry.getElement(scope)).toBeUndefined();
    expect(updates).toBe(2);
    unsubscribe();
  });
});
