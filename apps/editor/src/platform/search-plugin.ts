import {
  createAction,
  createActionMenuItem,
  createMenuRoot,
  createPlugin,
  createShortcut,
} from "@ptl/platform-core";
import { subtitleEditorScope, subtitleHasDocument, subtitlePlugin } from "@subtitle/platform";

import { SubtitleSearchModalContent } from "@/components/modals/subtitle-search-modal-content";
import { modalHostPlugin, type ModalContribution } from "./modal-host-plugin";

const searchModal: ModalContribution = {
  id: "editor.findReplace",
  title: "Find and replace",
  description: "Search subtitle text across the current document.",
  contentClassName: "h-[min(680px,calc(100vh-2rem))]",
  component: SubtitleSearchModalContent,
};

/** Edit menu owned by document-wide editing features. */
export const subtitleEditMenu = createMenuRoot({
  id: "subtitle.edit",
  title: "Edit",
  order: 20,
  groupOrder: ["search"],
});

/** Owns document-wide subtitle search, replace modal, and its keyboard entry point. */
export const searchPlugin = createPlugin({
  id: "editor.search",
  dependencies: [modalHostPlugin, subtitlePlugin] as const,
  setup({ actions, dependencies, extensions, keymap, menus }) {
    const modalHost = dependencies.get(modalHostPlugin);
    extensions.contribute(modalHost.modals, searchModal);
    extensions.register(subtitleEditMenu.items);
    menus.register(subtitleEditMenu);
    const show = actions.register(
      createAction({
        id: "editor.findReplace.show",
        title: "Find and replace",
        category: "Subtitle",
        enabled: subtitleHasDocument,
        handler: () => modalHost.open(searchModal),
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "editor.findReplace.item",
        menu: subtitleEditMenu,
        action: show,
        group: "search",
      }),
    );
    const shortcut = createShortcut({
      id: "editor.findReplace.show.shortcut",
      action: show,
      hotkey: "Mod+F",
      scope: subtitleEditorScope,
      preventDefault: true,
    });
    keymap.register(shortcut);
    return {
      expose: {
        modal: searchModal,
        menu: subtitleEditMenu,
        actions: { show },
        shortcuts: { show: shortcut },
      },
    };
  },
});
