import { createPlugin } from "@ptl/platform-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { Captions, Grid2X2, Magnet, Maximize2, Play, Plus } from "lucide-react";

import { timelinePlugin } from "./timeline-plugin";
import { SubtitleTimelinePanel } from "@/components/tools/subtitle-timeline-panel";

/** Connects the timeline platform plugin to its React Dock renderer. */
export const timelineReactPlugin = createPlugin({
  id: "editor.timeline.react",
  dependencies: [timelinePlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const timeline = dependencies.get(timelinePlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    extensions.contribute(dockReact.toolRenderers, {
      tool: timeline.tool,
      component: SubtitleTimelinePanel,
      icon: Captions,
      headerActionIcons: {
        [timeline.subtitleActions.togglePlayback.id]: Play,
        [timeline.subtitleActions.addCue.id]: Plus,
        [timeline.actions.fit.id]: Maximize2,
        [timeline.actions.toggleSnapping.id]: Magnet,
        [timeline.actions.toggleGridSnapping.id]: Grid2X2,
      },
    });
    return { expose: {} };
  },
});
