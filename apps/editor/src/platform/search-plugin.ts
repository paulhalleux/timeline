import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { createAction, createPlugin, createShortcut } from "@ptl/platform-core";
import { subtitleEditorScope, subtitleHasDocument, subtitlePlugin } from "@subtitle/platform";
import { Search } from "lucide-react";

import { SubtitleSearchPanel } from "@/components/tools/subtitle-search-panel";

/** Owns document-wide subtitle search, replace UI, and its keyboard entry point. */
export const searchPlugin = createPlugin({
  id: "editor.search",
  dependencies: [dockPlugin, dockReactPlugin, subtitlePlugin] as const,
  setup({ actions, dependencies, extensions, keymap }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const tool = createTool({
      id: "editor.search",
      title: "Search",
      defaultPlacement: "left-bottom",
      allowedPlacements: ["left-top", "left-bottom", "right-top", "right-bottom"],
      constraints: { minWidth: 240, preferredWidth: 320, maxWidth: 520 },
    });
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: SubtitleSearchPanel,
      icon: Search,
    });
    const show = actions.register(
      createAction({
        id: "editor.findReplace.show",
        title: "Find and replace",
        category: "Subtitle",
        enabled: subtitleHasDocument,
        handler: () => dock.runtime.tools.get(tool).show(),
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
    return { expose: { tool, actions: { show }, shortcuts: { show: shortcut } } };
  },
});
