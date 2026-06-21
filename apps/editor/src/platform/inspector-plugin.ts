import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { SlidersHorizontal } from "lucide-react";

import { documentInspectorSections, inspectorSections } from "./inspector-definitions";
import { InspectorPanel } from "@/components/tools/inspector-panel";

/** Owns the extensible Inspector Dock tool and renderer. */
export const inspectorPlugin = createPlugin({
  id: "editor.inspector",
  dependencies: [dockPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const tool = createTool({
      id: "editor.inspector",
      title: "Inspector",
      defaultPlacement: "right-top",
      defaultPanelVisible: true,
      constraints: { minWidth: 240, preferredWidth: 320, maxWidth: 520 },
    });
    extensions.register(inspectorSections);
    extensions.register(documentInspectorSections);
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: InspectorPanel,
      icon: SlidersHorizontal,
    });
    return {
      expose: {
        tool,
        sections: inspectorSections,
        documentSections: documentInspectorSections,
      },
    };
  },
});
