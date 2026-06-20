import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { History } from "lucide-react";

import { HistoryPanel } from "@/components/tools/history-panel";

/** Owns the subtitle history Dock tool and renderer. */
export const historyPlugin = createPlugin({
  id: "editor.history",
  dependencies: [dockPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const tool = createTool({
      id: "editor.history",
      title: "History",
      defaultPlacement: "left-bottom",
      constraints: { minWidth: 220, preferredWidth: 280, maxWidth: 440 },
    });
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: HistoryPanel,
      icon: History,
    });
    return { expose: { tool } };
  },
});
