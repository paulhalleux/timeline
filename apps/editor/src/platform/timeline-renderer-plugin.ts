import { createPlugin } from "@ptl/platform-core";
import { dockReactPlugin } from "@ptl/dock-react";
import {
  Captions,
  Focus,
  Flag,
  Grid2X2,
  Magnet,
  Maximize2,
  Play,
  Plus,
  Repeat2,
  Repeat1,
} from "lucide-react";

import { SubtitleTimelinePanel } from "@/components/tools/subtitle-timeline-panel";
import { timelinePlugin } from "./timeline-plugin";

/** Registers the React renderer and action icons for the timeline feature. */
export const timelineRendererPlugin = createPlugin({
  id: "editor.timeline.renderer",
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
        [timeline.actions.toggleFollowPlayhead.id]: Focus,
        [timeline.actions.toggleContentLoop.id]: Repeat2,
        [timeline.actions.toggleRegionLoop.id]: Repeat1,
        [timeline.actions.addMarker.id]: Flag,
        [timeline.actions.toggleSnapping.id]: Magnet,
        [timeline.actions.toggleGridSnapping.id]: Grid2X2,
      },
    });

    return { expose: {} };
  },
});
