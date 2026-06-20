import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { ListVideo } from "lucide-react";

import { CueListPanel } from "@/components/tools/cue-list-panel";

/** Owns the cue navigator Dock tool and renderer. */
export const cueListPlugin = createPlugin({
  id: "editor.cue-list",
  dependencies: [dockPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const tool = createTool({
      id: "editor.cue-list",
      title: "Cues",
      defaultPlacement: "left-top",
      defaultPanelVisible: true,
      allowedPlacements: ["left-top", "left-bottom", "right-top", "right-bottom"],
      constraints: { minWidth: 220, preferredWidth: 290, maxWidth: 460 },
    });
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: CueListPanel,
      icon: ListVideo,
    });
    return { expose: { tool } };
  },
});
