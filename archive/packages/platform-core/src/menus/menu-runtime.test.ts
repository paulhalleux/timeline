import { describe, expect, test } from "bun:test";

import {
  createAction,
  createActionMenuItem,
  createContextKey,
  createExtensionPoint,
  createMenu,
  createMenuRoot,
  createMenuSeparator,
  createPlatform,
  createPlugin,
  createSubmenuMenuItem,
  createShortcut,
  createToggleAction,
  createToggleMenuItem,
  MenuItemNotInvokableError,
} from "../index";

describe("menu runtime", () => {
  test("resolves nested actions, groups, generated separators, and invocation", async () => {
    const fileMenu = createMenuRoot({
      id: "main.file",
      title: "File",
      groupOrder: ["save", "export"],
    });
    const exportAsMenu = createMenu({
      id: "file.exportAs",
      title: "Export As",
    });
    const calls: string[] = [];
    const save = createAction({
      id: "file.save",
      title: "Save",
      handler({ source }) {
        calls.push(source.type);
      },
    });
    const exportAction = createAction<{ exporterId: string }, void>({
      id: "subtitle.export",
      title: "Export subtitle",
      handler({ input }) {
        calls.push(input.exporterId);
      },
    });
    const contracts = createPlugin({
      id: "contracts",
      setup({ actions }) {
        actions.register(save);
        actions.register(exportAction);
        return {
          expose: { fileMenu, exportAsMenu, save, exportAction },
        };
      },
    });
    const contributions = createPlugin({
      id: "contributions",
      dependencies: [contracts] as const,
      setup({ dependencies, menus }) {
        const api = dependencies.get(contracts);
        menus.contribute(
          createActionMenuItem({
            id: "file.save.item",
            menu: api.fileMenu,
            action: api.save,
            group: "save",
          }),
        );
        menus.contribute(
          createSubmenuMenuItem({
            id: "file.export.submenu",
            menu: api.fileMenu,
            submenu: api.exportAsMenu,
            group: "export",
          }),
        );
        menus.contribute(
          createActionMenuItem({
            id: "file.export.srt",
            menu: api.exportAsMenu,
            title: "Export as SubRip",
            action: api.exportAction,
            input: { exporterId: "srt" },
            group: "formats",
          }),
        );
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [contributions, contracts],
    });

    await platform.start();
    expect(platform.menus.select(fileMenu).get()).toEqual({
      id: "main.file",
      title: "File",
      items: [
        {
          type: "action",
          id: "file.save.item",
          title: "Save",
          enabled: true,
          visible: true,
          checked: undefined,
          action: save,
        },
        { type: "separator" },
        {
          type: "submenu",
          id: "file.export.submenu",
          title: "Export As",
          visible: true,
          items: [
            {
              type: "action",
              id: "file.export.srt",
              title: "Export as SubRip",
              enabled: true,
              visible: true,
              checked: undefined,
              action: exportAction,
            },
          ],
        },
      ],
    });

    await platform.menus.invoke("file.save.item");
    await platform.menus.invoke("file.export.srt");
    expect(calls).toEqual(["menu", "srt"]);
    await platform.dispose();
  });

  test("resolves visibility, enablement, toggle state, and input lazily", async () => {
    const menu = createMenuRoot({ id: "view", title: "View" });
    const visible = createContextKey({
      id: "visible",
      defaultValue: false,
    });
    const enabled = createContextKey({
      id: "enabled",
      defaultValue: false,
    });
    const checked = createContextKey({
      id: "checked",
      defaultValue: false,
    });
    const input = createContextKey({ id: "input", defaultValue: "first" });
    const calls: string[] = [];
    const action = createAction<string, void>({
      id: "normal",
      title: "Normal",
      enabled,
      handler({ input }) {
        calls.push(input);
      },
    });
    const toggle = createToggleAction({
      id: "toggle",
      title: "Toggle",
      checked,
      handler() {},
    });
    const contracts = createPlugin({
      id: "contracts",
      setup({ actions }) {
        actions.register(action);
        actions.register(toggle);
        return {
          expose: { menu, visible, enabled, checked, input, action, toggle },
        };
      },
    });
    const contribution = createPlugin({
      id: "contribution",
      dependencies: [contracts] as const,
      setup({ dependencies, menus }) {
        const api = dependencies.get(contracts);
        menus.contribute(
          createActionMenuItem({
            id: "normal.item",
            menu: api.menu,
            action: api.action,
            when: api.visible,
            input: ({ context }) => context.get(api.input),
          }),
        );
        menus.contribute(
          createToggleMenuItem({
            id: "toggle.item",
            menu: api.menu,
            action: api.toggle,
          }),
        );
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [contribution, contracts],
    });

    await platform.start();
    expect(
      platform.menus
        .select(menu)
        .get()
        .items.map((item) => item.type),
    ).toEqual(["toggle"]);

    platform.context.batch(() => {
      platform.context.set(visible, true);
      platform.context.set(enabled, true);
      platform.context.set(checked, true);
      platform.context.set(input, "latest");
    });
    const items = platform.menus.select(menu).get().items;
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "normal.item",
      enabled: true,
    });
    expect(items[1]).toMatchObject({
      id: "toggle.item",
      checked: true,
    });

    await platform.menus.invoke("normal.item");
    expect(calls).toEqual(["latest"]);
    await platform.dispose();
  });

  test("hides empty submenus and normalizes explicit separators", async () => {
    const root = createMenuRoot({ id: "root", title: "Root" });
    const empty = createMenu({ id: "empty", title: "Empty" });
    const contracts = createPlugin({
      id: "contracts",
      setup() {
        return { expose: { root, empty } };
      },
    });
    const contribution = createPlugin({
      id: "contribution",
      dependencies: [contracts] as const,
      setup({ menus }) {
        menus.contribute(createMenuSeparator({ id: "leading", menu: root }));
        menus.contribute(
          createSubmenuMenuItem({
            id: "empty.item",
            menu: root,
            submenu: empty,
          }),
        );
        menus.contribute(createMenuSeparator({ id: "trailing", menu: root }));
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [contribution, contracts],
    });

    await platform.start();
    expect(platform.menus.select(root).get().items).toEqual([]);
    await expect(platform.menus.invoke("empty.item")).rejects.toBeInstanceOf(
      MenuItemNotInvokableError,
    );
    await platform.dispose();
  });

  test("removes owned items in one resolved-model update", async () => {
    const menu = createMenuRoot({ id: "root", title: "Root" });
    const action = createAction({
      id: "action",
      title: "Action",
      handler() {},
    });
    const contracts = createPlugin({
      id: "contracts",
      setup({ actions }) {
        actions.register(action);
        return { expose: { menu, action } };
      },
    });
    const contribution = createPlugin({
      id: "contribution",
      dependencies: [contracts] as const,
      setup({ menus }) {
        menus.contribute(
          createActionMenuItem({
            id: "first",
            menu,
            action,
            group: "one",
          }),
        );
        menus.contribute(
          createActionMenuItem({
            id: "second",
            menu,
            action,
            group: "two",
          }),
        );
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [contribution, contracts],
    });

    await platform.start();
    const updates: unknown[] = [];
    platform.menus.select(menu).subscribe((next) => updates.push(next));
    await platform.dispose();

    expect(updates).toHaveLength(1);
    expect((updates[0] as { items: unknown[] }).items).toEqual([]);
  });

  test("resolves exporter-driven derived menu items through the menu item point", async () => {
    const menu = createMenuRoot({ id: "export", title: "Export" });
    const exportAction = createAction<{ exporterId: string }, void>({
      id: "export.action",
      title: "Export",
      handler() {},
    });
    const exporterPoint = createExtensionPoint<{
      id: string;
      title: string;
    }>({
      id: "exporters",
      key: (value) => value.id,
    });
    const contracts = createPlugin({
      id: "contracts",
      setup({ actions }) {
        actions.register(exportAction);
        return {
          expose: {
            menu,
            exporters: exporterPoint,
            exportAction,
          },
        };
      },
    });
    const projection = createPlugin({
      id: "projection",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        extensions.derive({
          id: "exporter-items",
          source: exporterPoint,
          target: menu.items,
          key: (item) => item.id,
          derive: (values) =>
            values.map((value) =>
              createActionMenuItem({
                id: `export.${value.id}`,
                menu,
                title: `Export as ${value.title}`,
                action: exportAction,
                input: { exporterId: value.id },
              }),
            ),
        });
        return {
          expose: {
            add(value: { id: string; title: string }) {
              return extensions.contribute(exporterPoint, value);
            },
          },
        };
      },
    });
    const platform = createPlatform({ plugins: [projection, contracts] });

    await platform.start();
    platform.plugins.get(projection).add({ id: "srt", title: "SubRip" });

    expect(platform.menus.select(menu).get().items).toMatchObject([
      {
        type: "action",
        id: "export.srt",
        title: "Export as SubRip",
      },
    ]);
    await platform.dispose();
  });

  test("keeps derived menu items reactive to action and context state", async () => {
    const menu = createMenuRoot({ id: "derived.toggle", title: "Derived" });
    const checked = createContextKey({
      id: "derived.checked",
      defaultValue: false,
    });
    const source = createExtensionPoint<{ id: string }>({
      id: "derived.sources",
      key: (value) => value.id,
    });
    const toggle = createToggleAction({
      id: "derived.action",
      title: "Derived toggle",
      checked,
      handler() {},
    });
    const contracts = createPlugin({
      id: "derived.contracts",
      setup({ actions, context, extensions }) {
        actions.register(toggle);
        extensions.register(source);
        extensions.register(menu.items);
        return {
          expose: {
            menu,
            checked,
            source,
            toggle,
            setChecked(value: boolean) {
              context.set(checked, value);
            },
          },
        };
      },
    });
    const projection = createPlugin({
      id: "derived.projection",
      dependencies: [contracts] as const,
      setup({ dependencies, extensions, menus }) {
        const api = dependencies.get(contracts);
        menus.register(api.menu);
        extensions.derive({
          id: "derived.toggle-items",
          source: api.source,
          target: api.menu.items,
          key: (item) => item.id,
          derive: (values) =>
            values.map((value) =>
              createToggleMenuItem({
                id: `derived.${value.id}`,
                menu: api.menu,
                action: api.toggle,
                checked: api.checked,
              }),
            ),
        });
        extensions.contribute(api.source, { id: "one" });
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [projection, contracts],
    });

    await platform.start();
    expect(platform.menus.select(menu).get().items[0]).toMatchObject({
      checked: false,
    });
    platform.plugins.get(contracts).setChecked(true);
    expect(platform.menus.select(menu).get().items[0]).toMatchObject({
      checked: true,
    });
    await platform.dispose();
  });

  test("updates menu labels from the primary formatted shortcut", async () => {
    const menu = createMenuRoot({ id: "file", title: "File" });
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
    const contracts = createPlugin({
      id: "contracts",
      setup({ actions, keymap }) {
        actions.register(action);
        keymap.register(shortcut);
        return { expose: { menu, action, shortcut } };
      },
    });
    const contribution = createPlugin({
      id: "contribution",
      dependencies: [contracts] as const,
      setup({ dependencies, menus }) {
        const api = dependencies.get(contracts);
        menus.contribute(
          createActionMenuItem({
            id: "save.item",
            menu: api.menu,
            action: api.action,
          }),
        );
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [contribution, contracts],
    });

    await platform.start();
    expect(platform.menus.select(menu).get().items[0]).toMatchObject({
      shortcut: "Mod+S",
    });
    platform.keymap.setAdapter({
      normalize: (hotkey) => hotkey,
      format: () => "⌘S",
    });
    expect(platform.menus.select(menu).get().items[0]).toMatchObject({
      shortcut: "⌘S",
    });
    await platform.dispose();
  });
});
