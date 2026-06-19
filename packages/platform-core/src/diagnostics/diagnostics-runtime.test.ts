import { describe, expect, test } from "bun:test";
import { createMemoryPersistenceAdapter } from "@ptl/persistence";

import {
  createAction,
  createPlatform,
  createPlugin,
  createSetting,
  createSettingsGroup,
  createSettingsPage,
  createShortcut,
} from "../index";

describe("diagnostics runtime", () => {
  test("reports, replaces, filters, and owns active diagnostics", async () => {
    const plugin = createPlugin({
      id: "reporter",
      setup({ diagnostics }) {
        diagnostics.report({
          id: "active",
          code: "active-problem",
          severity: "warning",
          source: "platform",
          kind: "active",
          message: "First",
        });
        diagnostics.replace("active", {
          code: "active-problem",
          severity: "error",
          source: "platform",
          kind: "active",
          message: "Updated",
        });
        diagnostics.report({
          id: "event-1",
          code: "historical",
          severity: "info",
          source: "actions",
          kind: "event",
          message: "Occurred",
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.diagnostics.getAll()).toHaveLength(2);
    expect(platform.diagnostics.selectBySource("platform").get()).toMatchObject([
      { id: "active", message: "Updated", pluginId: "reporter" },
    ]);

    await platform.dispose();
    expect(platform.diagnostics.getAll()).toMatchObject([{ id: "event-1", kind: "event" }]);
  });

  test("records action failures while preserving rejection", async () => {
    const failure = new Error("boom");
    const action = createAction({
      id: "broken",
      title: "Broken",
      handler() {
        throw failure;
      },
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions }) {
        actions.register(action);
        return { expose: { action } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    await expect(platform.actions.execute(action)).rejects.toBe(failure);
    expect(platform.diagnostics.getAll()).toMatchObject([
      {
        code: "action-execution-failed",
        source: "actions",
        pluginId: "owner",
      },
    ]);
    await platform.dispose();
  });

  test("adds and removes active keymap conflict diagnostics", async () => {
    const action = createAction({
      id: "action",
      title: "Action",
      handler() {},
    });
    const first = createShortcut({
      id: "first",
      action,
      hotkey: "Mod+K",
    });
    const second = createShortcut({
      id: "second",
      action,
      hotkey: "mod+k",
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
    platform.keymap.setAdapter({
      normalize: (value) => value.toLowerCase(),
      format: (value) => value,
    });
    expect(platform.diagnostics.selectBySource("keymap").get()).toMatchObject([
      { code: "keybinding-conflict", kind: "active" },
    ]);
    platform.keymap.setOverride(second, { type: "disable" });
    expect(platform.diagnostics.selectBySource("keymap").get()).toEqual([]);
    await platform.dispose();
  });

  test("reports invalid persisted settings and clears on owner disposal", async () => {
    const page = createSettingsPage({ id: "page", title: "Page" });
    const group = createSettingsGroup({ id: "group", page });
    const setting = createSetting({
      id: "count",
      title: "Count",
      group,
      defaultValue: 1,
      control: { type: "number" },
      validate(value) {
        if (typeof value !== "number" || value < 0) throw new Error("invalid");
        return value;
      },
    });
    const adapter = createMemoryPersistenceAdapter({
      initialRecords: {
        "platform.settings": {
          version: 1,
          value: { values: { count: -1 } },
        },
      },
    });
    const plugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(page);
        settings.registerGroup(group);
        settings.register(setting);
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [plugin],
      settingsPersistence: { adapter },
    });

    await platform.start();
    await platform.settings.hydrate();
    expect(platform.diagnostics.selectBySource("settings").get()).toMatchObject([
      { code: "invalid-persisted-setting", kind: "active" },
    ]);
    await platform.dispose();
    expect(platform.diagnostics.selectBySource("settings").get()).toEqual([]);
  });

  test("isolates failing sinks and returns immutable inspection snapshots", async () => {
    const received: string[] = [];
    const plugin = createPlugin({
      id: "plugin",
      setup({ diagnostics }) {
        diagnostics.report({
          id: "event",
          code: "event",
          severity: "info",
          source: "platform",
          kind: "event",
          message: "Event",
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [plugin],
      diagnostics: {
        sinks: [
          () => {
            throw new Error("sink failed");
          },
          (diagnostic) => received.push(diagnostic.id),
        ],
      },
    });

    await platform.start();
    const inspection = platform.inspect();
    expect(received).toEqual(["event"]);
    expect(inspection).toMatchObject({
      status: { phase: "ready" },
      plugins: [{ id: "plugin", status: { phase: "active" } }],
      diagnostics: [{ id: "event" }],
    });
    expect(Object.isFrozen(inspection)).toBe(true);
    expect(Object.isFrozen(inspection.plugins)).toBe(true);
    await platform.dispose();
  });
});
