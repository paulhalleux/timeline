import { createPlatform } from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { assPlugin, srtPlugin, subtitlePlugin, webVttPlugin } from "@subtitle/platform";

import { timelinePlugin } from "./timeline-plugin";
import { timelineRendererPlugin } from "./timeline-renderer-plugin";
import { workspacePlugin } from "./workspace-plugin";
import { mediaPlugin } from "./media-plugin";
import { cueListPlugin } from "./cue-list-plugin";
import { historyPlugin } from "./history-plugin";
import { inspectorPlugin } from "./inspector-plugin";
import { problemsPlugin } from "./problems-plugin";
import { assInspectorPlugin } from "./ass-inspector-plugin";
import { webVttInspectorPlugin } from "./webvtt-inspector-plugin";
import { searchPlugin } from "./search-plugin";
import { modalHostPlugin } from "./modal-host-plugin";

/** Creates and initializes one isolated editor platform instance. */
export const createEditorPlatform = async () => {
  const platform = createPlatform({
    plugins: [
      assInspectorPlugin,
      webVttInspectorPlugin,
      inspectorPlugin,
      cueListPlugin,
      historyPlugin,
      problemsPlugin,
      searchPlugin,
      modalHostPlugin,
      workspacePlugin,
      mediaPlugin,
      timelineRendererPlugin,
      timelinePlugin,
      srtPlugin,
      webVttPlugin,
      assPlugin,
      subtitlePlugin,
      dockReactPlugin,
      dockPlugin,
    ],
  });
  await platform.start();
  const dock = platform.plugins.get(dockPlugin);
  await dock.runtime.workspaces.get(platform.plugins.get(workspacePlugin).workspace).show();
  return platform;
};
