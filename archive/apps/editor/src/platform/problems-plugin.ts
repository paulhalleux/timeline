import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { CircleAlert } from "lucide-react";

import { ProblemsPanel } from "@/components/tools/problems-panel";

/** Owns the subtitle diagnostics Dock tool and renderer. */
export const problemsPlugin = createPlugin({
  id: "editor.problems",
  dependencies: [dockPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const tool = createTool({
      id: "editor.problems",
      title: "Problems",
      defaultPlacement: "right-bottom",
      constraints: { minWidth: 240, preferredWidth: 320, maxWidth: 520 },
    });
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: ProblemsPanel,
      icon: CircleAlert,
    });
    return { expose: { tool } };
  },
});
