import { describe, expect, test } from "bun:test";
import { createMemoryPersistenceAdapter } from "@ptl/persistence";

import { createPlatform } from "../../index";
import {
  autoSaveSetting,
  documentDirty,
  documentPlugin,
  exportAsMenu,
  formatAPlugin,
  formatBPlugin,
  hasOpenDocument,
} from "./index";

const fixturePlugins = [formatBPlugin, documentPlugin, formatAPlugin] as const;

describe("document platform integration fixture", () => {
  test("activates arbitrary plugin order and derives exporter menus", async () => {
    const platform = createPlatform({ plugins: fixturePlugins });

    await platform.start();
    const menu = platform.menus.select(exportAsMenu).get();

    expect(menu.items.map((item) => item.type === "action" && item.title)).toEqual([
      "Export as Format B",
      "Export as Format A",
    ]);
    expect(
      platform.extensions.getAll(platform.plugins.get(documentPlugin).extensionPoints.exporters),
    ).toHaveLength(2);
    await platform.dispose();
  });

  test("propagates domain state through context, actions, menus, and keymap", async () => {
    const platform = createPlatform({ plugins: fixturePlugins });
    await platform.start();
    const document = platform.plugins.get(documentPlugin);

    expect(platform.actions.getState(document.actions.save).get().enabled).toBe(false);
    await platform.actions.execute(document.actions.open, {
      id: "doc-1",
      title: "Example",
      content: "Hello",
    });
    document.edit("Hello world");

    expect(platform.context.get(hasOpenDocument)).toBe(true);
    expect(platform.context.get(documentDirty)).toBe(true);
    expect(platform.actions.getState(document.actions.save).get().enabled).toBe(true);
    expect(platform.keymap.select(document.shortcuts.save).get().active).toBe(true);
    expect(
      platform.menus
        .select(document.menus.file)
        .get()
        .items.find((item) => item.type === "action"),
    ).toMatchObject({ id: "document.save.item", enabled: true });

    await platform.keymap.invoke(document.shortcuts.save);
    expect(platform.context.get(documentDirty)).toBe(false);
    await platform.dispose();
  });

  test("invokes an exporter-derived menu item end-to-end", async () => {
    const platform = createPlatform({ plugins: fixturePlugins });
    await platform.start();
    const document = platform.plugins.get(documentPlugin);
    await platform.actions.execute(document.actions.open, {
      id: "doc-1",
      title: "Example",
      content: "Hello",
    });

    await expect(platform.menus.invoke("document.export.format-a")).resolves.toBe("format-a:Hello");
    await platform.dispose();
  });

  test("round-trips typed settings and keymap overrides", async () => {
    const persistence = createMemoryPersistenceAdapter();
    const first = createPlatform({
      plugins: fixturePlugins,
      settingsPersistence: { adapter: persistence },
      keymapPersistence: { adapter: persistence },
    });
    await first.start();
    const firstDocument = first.plugins.get(documentPlugin);
    const firstFormatA = first.plugins.get(formatAPlugin);

    first.settings.set(autoSaveSetting, true);
    first.settings.set(firstFormatA.settings.lineEnding, "crlf");
    first.keymap.setOverride(firstDocument.shortcuts.save, {
      type: "replace",
      hotkey: "Mod+Shift+S",
    });
    await Promise.all([first.settings.flush(), first.keymap.flush()]);
    await first.dispose();

    const second = createPlatform({
      plugins: fixturePlugins,
      settingsPersistence: { adapter: persistence },
      keymapPersistence: { adapter: persistence },
    });
    await second.start();
    await Promise.all([second.settings.hydrate(), second.keymap.hydrate()]);
    const secondDocument = second.plugins.get(documentPlugin);
    const secondFormatA = second.plugins.get(formatAPlugin);

    expect(second.settings.get(autoSaveSetting)).toBe(true);
    expect(second.settings.get(secondFormatA.settings.lineEnding)).toBe("crlf");
    expect(second.keymap.select(secondDocument.shortcuts.save).get().hotkey).toBe("Mod+Shift+S");
    await second.dispose();
  });

  test("keeps platform instances isolated", async () => {
    const first = createPlatform({ plugins: fixturePlugins });
    const second = createPlatform({ plugins: fixturePlugins });
    await Promise.all([first.start(), second.start()]);

    await first.actions.execute(first.plugins.get(documentPlugin).actions.open, {
      id: "first",
      title: "First",
      content: "One",
    });

    expect(first.plugins.get(documentPlugin).state.get().id).toBe("first");
    expect(second.plugins.get(documentPlugin).state.get().id).toBeUndefined();
    await first.dispose();
    expect(second.status.get().phase).toBe("ready");
    await second.dispose();
  });
});
