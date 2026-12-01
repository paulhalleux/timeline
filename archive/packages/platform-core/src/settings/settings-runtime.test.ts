import { describe, expect, test } from "bun:test";
import { createMemoryPersistenceAdapter } from "@ptl/persistence";

import {
  createContextKey,
  createPlatform,
  createPlugin,
  createSetting,
  createSettingsGroup,
  createSettingsPage,
  DuplicateSettingsDefinitionError,
  PlatformStartupError,
  PluginSetupError,
} from "../index";

const createDefinitions = () => {
  const editor = createSettingsPage({
    id: "editor",
    title: "Editor",
    order: 100,
  });
  const subtitles = createSettingsPage({
    id: "editor.subtitles",
    title: "Subtitles",
    parent: editor,
    order: 200,
  });
  const timing = createSettingsGroup({
    id: "subtitle.timing",
    title: "Timing",
    page: subtitles,
    order: 100,
  });
  const frameRate = createSetting({
    id: "subtitle.frameRate",
    title: "Frame rate",
    group: timing,
    defaultValue: 25,
    control: { type: "number", min: 1, max: 120, step: 0.001 },
    validate(value) {
      if (typeof value !== "number" || value <= 0 || value > 120) {
        throw new Error("Invalid frame rate");
      }
      return value;
    },
  });
  const snap = createSetting({
    id: "subtitle.snap",
    title: "Snap to frames",
    group: timing,
    defaultValue: true,
    control: { type: "boolean" },
  });
  return { editor, subtitles, timing, frameRate, snap };
};

describe("settings runtime", () => {
  test("provides typed values, validation, reset, and stable selection", async () => {
    const definitions = createDefinitions();
    const plugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        settings.register(definitions.snap);
        return { expose: definitions };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    const selected = platform.settings.select(definitions.frameRate);
    expect(platform.settings.get(definitions.frameRate)).toBe(25);
    platform.settings.set(definitions.frameRate, 30);
    expect(selected.get()).toBe(30);
    expect(platform.settings.isModified(definitions.frameRate)).toBe(true);
    expect(() => platform.settings.set(definitions.frameRate, 0)).toThrow("Invalid frame rate");
    expect(selected.get()).toBe(30);
    platform.settings.reset(definitions.frameRate);
    expect(selected.get()).toBe(25);
    expect(platform.settings.isModified(definitions.frameRate)).toBe(false);
    await platform.dispose();
  });

  test("resolves nested hierarchy, controls, visibility, and restart metadata", async () => {
    const definitions = createDefinitions();
    const advanced = createContextKey({
      id: "advanced",
      defaultValue: false,
    });
    const custom = createSetting({
      id: "subtitle.custom",
      title: "Custom",
      group: definitions.timing,
      defaultValue: "value",
      control: { type: "custom", renderer: "custom-editor" },
      visible: advanced,
      requiresRestart: true,
    });
    const keymapPage = createSettingsPage({
      id: "keymap",
      title: "Keymap",
      renderer: "keymap-editor",
      order: 1000,
    });
    const plugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerPage(keymapPage);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        settings.register(custom);
        return { expose: { ...definitions, advanced, custom, keymapPage } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.settings.selectModel().get()).toMatchObject({
      pages: [
        {
          id: "editor",
          children: [
            {
              id: "editor.subtitles",
              groups: [
                {
                  id: "subtitle.timing",
                  settings: [{ id: "subtitle.frameRate" }],
                },
              ],
            },
          ],
        },
        { id: "keymap", renderer: "keymap-editor" },
      ],
    });
    platform.context.set(advanced, true);
    const settings = platform.settings.selectModel().get().pages[0]!.children[0]!
      .groups[0]!.settings;
    expect(settings.at(-1)).toMatchObject({
      id: "subtitle.custom",
      requiresRestart: true,
      control: { type: "custom", renderer: "custom-editor" },
    });
    await platform.dispose();
  });

  test("persists explicit values and restores dormant plugin values", async () => {
    const adapter = createMemoryPersistenceAdapter();
    const definitions = createDefinitions();
    const firstPlugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        return { expose: definitions };
      },
    });
    const first = createPlatform({
      plugins: [firstPlugin],
      settingsPersistence: { adapter },
    });

    await first.start();
    first.settings.set(definitions.frameRate, 30);
    await first.settings.flush();
    await first.dispose();

    const absent = createPlatform({
      settingsPersistence: { adapter },
    });
    await absent.start();
    await absent.settings.hydrate();
    await absent.settings.flush();
    await absent.dispose();

    const secondPlugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        return { expose: definitions };
      },
    });
    const second = createPlatform({
      plugins: [secondPlugin],
      settingsPersistence: { adapter },
    });
    await second.start();
    await second.settings.hydrate();
    expect(second.settings.get(definitions.frameRate)).toBe(30);
    await second.dispose();
  });

  test("falls back from invalid persisted values while preserving raw data", async () => {
    const adapter = createMemoryPersistenceAdapter({
      initialRecords: {
        "platform.settings": {
          version: 1,
          value: { values: { "subtitle.frameRate": -1 } },
        },
      },
    });
    const definitions = createDefinitions();
    const plugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        return { expose: definitions };
      },
    });
    const platform = createPlatform({
      plugins: [plugin],
      settingsPersistence: { adapter },
    });

    await platform.start();
    await platform.settings.hydrate();
    expect(platform.settings.get(definitions.frameRate)).toBe(25);
    await platform.settings.flush();
    const record = await adapter.read<{ values: Record<string, unknown> }>("platform.settings");
    expect(record?.value.values["subtitle.frameRate"]).toBe(-1);
    await platform.dispose();
  });

  test("rejects duplicate definition identifiers", async () => {
    const first = createSettingsPage({ id: "same", title: "First" });
    const second = createSettingsPage({ id: "same", title: "Second" });
    const firstPlugin = createPlugin({
      id: "first",
      setup({ settings }) {
        settings.registerPage(first);
        return { expose: {} };
      },
    });
    const secondPlugin = createPlugin({
      id: "second",
      setup({ settings }) {
        settings.registerPage(second);
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [firstPlugin, secondPlugin],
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
      expect(setupError?.cause).toBeInstanceOf(DuplicateSettingsDefinitionError);
    }
  });

  test("removes an owned hierarchy in one model update", async () => {
    const definitions = createDefinitions();
    const plugin = createPlugin({
      id: "settings",
      setup({ settings }) {
        settings.registerPage(definitions.editor);
        settings.registerPage(definitions.subtitles);
        settings.registerGroup(definitions.timing);
        settings.register(definitions.frameRate);
        settings.register(definitions.snap);
        return { expose: definitions };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    const updates: unknown[] = [];
    platform.settings.selectModel().subscribe((next) => updates.push(next));
    await platform.dispose();

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({ pages: [] });
  });
});
