import { describe, expect, test } from "bun:test";
import { createMemoryPersistenceAdapter } from "@ptl/persistence";

import {
  createAction,
  createElementShortcutScope,
  createPlatform,
  createPlugin,
  createShortcut,
  DuplicateShortcutScopeRegistrationError,
  DuplicateShortcutError,
  PlatformStartupError,
  PluginSetupError,
  UnknownShortcutError,
} from "../index";

describe("keymap runtime", () => {
  test("registers global shortcuts and invokes typed action input", async () => {
    const calls: string[] = [];
    const action = createAction<{ id: string }, void>({
      id: "open",
      title: "Open",
      handler({ input, source }) {
        calls.push(`${input.id}:${source.type}`);
      },
    });
    const shortcut = createShortcut({
      id: "open.shortcut",
      action,
      hotkey: "Mod+O",
      input: { id: "document" },
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(shortcut);
        return { expose: { action, shortcut } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.keymap.select(shortcut).get()).toMatchObject({
      hotkey: "Mod+O",
      displayLabel: "Mod+O",
      scope: { type: "global" },
      active: true,
      disabled: false,
    });
    await platform.keymap.invoke(shortcut);
    expect(calls).toEqual(["document:keybinding"]);
    await platform.dispose();
  });

  test("activates element scopes only while mounted by the adapter", async () => {
    const scope = createElementShortcutScope("subtitle.editor");
    const action = createAction({
      id: "delete",
      title: "Delete",
      handler() {},
    });
    const shortcut = createShortcut({
      id: "delete.shortcut",
      action,
      hotkey: "Backspace",
      scope,
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(shortcut);
        return { expose: { action, shortcut, scope } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.keymap.select(shortcut).get().active).toBe(false);
    platform.keymap.setScopeActive(scope, true);
    expect(platform.keymap.select(shortcut).get().active).toBe(true);
    expect(() => platform.keymap.setScopeActive(scope, true)).toThrow(
      DuplicateShortcutScopeRegistrationError,
    );
    platform.keymap.setScopeActive(scope, false);
    expect(platform.keymap.select(shortcut).get().active).toBe(false);
    await expect(platform.keymap.invoke(shortcut)).rejects.toBeInstanceOf(UnknownShortcutError);
    await platform.dispose();
  });

  test("applies replace and disable overrides and restores dormant overrides", async () => {
    const action = createAction({
      id: "save",
      title: "Save",
      handler() {},
    });
    const shortcut = createShortcut({
      id: "save.shortcut",
      action,
      hotkey: "Mod+S",
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(shortcut);
        return { expose: { action, shortcut } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    platform.keymap.setOverride(shortcut, {
      type: "replace",
      hotkey: "Mod+Shift+S",
    });
    await platform.start();
    expect(platform.keymap.select(shortcut).get().hotkey).toBe("Mod+Shift+S");

    platform.keymap.setOverride(shortcut, { type: "disable" });
    expect(platform.keymap.select(shortcut).get()).toMatchObject({
      active: false,
      disabled: true,
    });
    platform.keymap.clearOverride(shortcut);
    expect(platform.keymap.select(shortcut).get().hotkey).toBe("Mod+S");
    await platform.dispose();
  });

  test("uses adapter normalization and formatting for conflicts and labels", async () => {
    const action = createAction({
      id: "action",
      title: "Action",
      handler() {},
    });
    const first = createShortcut({
      id: "first",
      action,
      hotkey: "Mod+S",
    });
    const second = createShortcut({
      id: "second",
      action,
      hotkey: "mod+s",
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(first);
        keymap.register(second);
        return { expose: { action, first, second } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.keymap.select(first).get().conflicted).toBe(false);
    platform.keymap.setAdapter({
      normalize: (hotkey) => hotkey.toLowerCase(),
      format: (hotkey) => `formatted:${hotkey}`,
    });

    expect(platform.keymap.select(first).get()).toMatchObject({
      conflicted: true,
      displayLabel: "formatted:Mod+S",
    });
    expect(platform.keymap.select(second).get().conflicted).toBe(true);
    await platform.dispose();
  });

  test("rejects duplicate shortcut identifiers", async () => {
    const action = createAction({
      id: "action",
      title: "Action",
      handler() {},
    });
    const first = createShortcut({
      id: "duplicate",
      action,
      hotkey: "A",
    });
    const second = createShortcut({
      id: "duplicate",
      action,
      hotkey: "B",
    });
    const firstPlugin = createPlugin({
      id: "first",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(first);
        return { expose: {} };
      },
    });
    const secondPlugin = createPlugin({
      id: "second",
      dependencies: [firstPlugin] as const,
      setup({ keymap }) {
        keymap.register(second);
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [secondPlugin, firstPlugin],
    });

    try {
      await platform.start();
      throw new Error("Expected startup failure");
    } catch (error) {
      expect(error).toBeInstanceOf(PlatformStartupError);
      const failure = (error as PlatformStartupError).failures.get("second");
      const setupError =
        failure?.phase === "failed" && failure.error instanceof PluginSetupError
          ? failure.error
          : undefined;
      expect(setupError?.cause).toBeInstanceOf(DuplicateShortcutError);
    }
  });

  test("round-trips overrides and preserves them while definitions are absent", async () => {
    const adapter = createMemoryPersistenceAdapter();
    const action = createAction({
      id: "save",
      title: "Save",
      handler() {},
    });
    const shortcut = createShortcut({
      id: "save.shortcut",
      action,
      hotkey: "Mod+S",
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(shortcut);
        return { expose: { action, shortcut } };
      },
    });
    const first = createPlatform({
      plugins: [plugin],
      keymapPersistence: { adapter },
    });

    await first.start();
    first.keymap.setOverride(shortcut, {
      type: "replace",
      hotkey: "Mod+Shift+S",
    });
    await first.keymap.flush();
    await first.dispose();

    const absent = createPlatform({ keymapPersistence: { adapter } });
    await absent.start();
    await absent.keymap.hydrate();
    await absent.keymap.flush();
    await absent.dispose();

    const second = createPlatform({
      plugins: [plugin],
      keymapPersistence: { adapter },
    });
    await second.start();
    await second.keymap.hydrate();
    expect(second.keymap.select(shortcut).get().hotkey).toBe("Mod+Shift+S");
    await second.dispose();
  });
});
