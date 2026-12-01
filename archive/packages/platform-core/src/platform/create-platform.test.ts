import { describe, expect, test } from "bun:test";

import { createPlatform, PlatformDisposedError, PluginNotActiveError } from "../index";

describe("createPlatform", () => {
  test("starts and disposes an empty platform", async () => {
    const platform = createPlatform();
    const phases: string[] = [];
    platform.status.subscribe((next) => phases.push(next.phase));

    expect(platform.status.get()).toEqual({ phase: "idle" });
    await platform.start();
    expect(platform.status.get()).toEqual({ phase: "ready" });
    await platform.dispose();
    expect(platform.status.get()).toEqual({ phase: "disposed" });
    expect(phases).toEqual(["starting", "ready", "disposing", "disposed"]);
  });

  test("shares concurrent lifecycle promises and is idempotent", async () => {
    const platform = createPlatform();

    const firstStart = platform.start();
    expect(platform.start()).toBe(firstStart);
    await firstStart;
    await expect(platform.start()).resolves.toBeUndefined();

    const firstDispose = platform.dispose();
    expect(platform.dispose()).toBe(firstDispose);
    await firstDispose;
    await expect(platform.dispose()).resolves.toBeUndefined();
  });

  test("rejects start after disposal", async () => {
    const platform = createPlatform();
    await platform.dispose();

    await expect(platform.start()).rejects.toBeInstanceOf(PlatformDisposedError);
  });

  test("requires activation before plugin runtime access", () => {
    const plugin = {
      id: "uninstalled",
      dependencies: [],
    } as never;
    const platform = createPlatform();

    expect(() => platform.plugins.get(plugin)).toThrow(PluginNotActiveError);
    expect(platform.plugins.tryGet(plugin)).toBeUndefined();
    expect(platform.plugins.getStatus(plugin)).toBeUndefined();
  });

  test("isolates platform instances and services", async () => {
    const first = createPlatform();
    const second = createPlatform();

    expect(first).not.toBe(second);
    expect(first.plugins).not.toBe(second.plugins);
    expect(first.status).not.toBe(second.status);

    await first.start();
    expect(first.status.get().phase).toBe("ready");
    expect(second.status.get().phase).toBe("idle");
  });

  test("exposes only deliberate root exports", async () => {
    const publicApi = await import("../index");

    expect(Object.keys(publicApi).sort()).toEqual([
      "ActionDisabledError",
      "DerivedContributionError",
      "DuplicateActionError",
      "DuplicateContextKeyIdError",
      "DuplicateDerivedContributionKeyError",
      "DuplicateExtensionContributionError",
      "DuplicateExtensionPointIdError",
      "DuplicateMenuIdError",
      "DuplicateMenuItemIdError",
      "DuplicatePluginIdError",
      "DuplicateSettingsDefinitionError",
      "DuplicateShortcutError",
      "DuplicateShortcutScopeRegistrationError",
      "MenuItemNotInvokableError",
      "MissingPluginDependencyError",
      "OwnerDisposedError",
      "PlatformDisposedError",
      "PlatformStartupError",
      "PluginDependencyCycleError",
      "PluginNotActiveError",
      "PluginSetupError",
      "UnknownActionError",
      "UnknownExtensionPointError",
      "UnknownMenuError",
      "UnknownSettingDefinitionError",
      "UnknownShortcutError",
      "and",
      "createAction",
      "createActionMenuItem",
      "createContextKey",
      "createElementShortcutScope",
      "createExtensionPoint",
      "createMenu",
      "createMenuRoot",
      "createMenuSeparator",
      "createPlatform",
      "createPlugin",
      "createSetting",
      "createSettingsGroup",
      "createSettingsPage",
      "createShortcut",
      "createSubmenuMenuItem",
      "createToggleAction",
      "createToggleMenuItem",
      "equals",
      "falsy",
      "globalShortcutScope",
      "not",
      "notEquals",
      "or",
      "truthy",
    ]);
  });
});
