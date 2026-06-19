import { createStore } from "@ptl/store";

import {
  and,
  createAction,
  createActionMenuItem,
  createPlugin,
  createShortcut,
  createSubmenuMenuItem,
} from "../../index";
import {
  autoSaveSetting,
  documentDirty,
  documentExporters,
  documentGeneralSettings,
  documentImporters,
  documentSettingsPage,
  exportAsMenu,
  fileMenu,
  hasOpenDocument,
} from "./document-definitions";
import type { DocumentState } from "./document-types";

const initialState: DocumentState = {
  content: "",
  dirty: false,
};

/** Host plugin for the integrated document platform fixture. */
export const documentPlugin = createPlugin({
  id: "document",
  setup({ actions, context, extensions, keymap, menus, owner, settings }) {
    const state = owner.add(
      createStore<DocumentState>(initialState, {
        name: "document.state",
      }),
    );

    context.bind({
      key: hasOpenDocument,
      store: state,
      select: (value) => value.id !== undefined,
    });
    context.bind({
      key: documentDirty,
      store: state,
      select: (value) => value.dirty,
    });

    extensions.register(documentImporters);
    extensions.register(documentExporters);
    extensions.register(fileMenu.items);
    extensions.register(exportAsMenu.items);
    menus.register(fileMenu);
    menus.register(exportAsMenu);

    const openAction = createAction<{ id: string; title: string; content: string }, void>({
      id: "document.open",
      title: "Open Document",
      handler({ input }) {
        state.set({ ...input, dirty: false });
      },
    });
    const saveAction = createAction({
      id: "document.save",
      title: "Save",
      enabled: hasOpenDocument,
      handler() {
        state.update((document) => {
          document.dirty = false;
        });
      },
    });
    const exportAction = createAction<{ exporterId: string }, string>({
      id: "document.export",
      title: "Export Document",
      enabled: and(hasOpenDocument),
      handler({ input }) {
        const exporter = extensions
          .getAll(documentExporters)
          .find((candidate) => candidate.id === input.exporterId);
        if (!exporter) throw new Error(`Unknown exporter ${input.exporterId}`);
        return exporter.export(state.get());
      },
    });

    actions.register(openAction);
    actions.register(saveAction);
    actions.register(exportAction);

    menus.contribute(
      createActionMenuItem({
        id: "document.save.item",
        menu: fileMenu,
        action: saveAction,
        group: "save",
      }),
    );
    menus.contribute(
      createSubmenuMenuItem({
        id: "document.export.submenu",
        menu: fileMenu,
        submenu: exportAsMenu,
        group: "export",
      }),
    );
    extensions.derive({
      id: "document.exporter-menu-items",
      source: documentExporters,
      target: exportAsMenu.items,
      key: (item) => item.id,
      derive: (exporters) =>
        exporters.map((exporter) =>
          createActionMenuItem({
            id: `document.export.${exporter.id}`,
            menu: exportAsMenu,
            title: `Export as ${exporter.title}`,
            action: exportAction,
            input: { exporterId: exporter.id },
          }),
        ),
    });

    const saveShortcut = createShortcut({
      id: "document.save.shortcut",
      action: saveAction,
      hotkey: "Mod+S",
      when: hasOpenDocument,
      preventDefault: true,
    });
    keymap.register(saveShortcut);

    settings.registerPage(documentSettingsPage);
    settings.registerGroup(documentGeneralSettings);
    settings.register(autoSaveSetting);

    return {
      expose: {
        state: state.readonly(),
        edit(content: string) {
          state.update((document) => {
            document.content = content;
            document.dirty = true;
          });
        },
        actions: { open: openAction, save: saveAction, export: exportAction },
        extensionPoints: {
          importers: documentImporters,
          exporters: documentExporters,
        },
        menus: { file: fileMenu, exportAs: exportAsMenu },
        contextKeys: { hasOpenDocument, documentDirty },
        settings: { autoSave: autoSaveSetting },
        settingsPages: { document: documentSettingsPage },
        shortcuts: { save: saveShortcut },
      },
    };
  },
});
