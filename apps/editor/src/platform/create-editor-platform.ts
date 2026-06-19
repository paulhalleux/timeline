import { createPlatform } from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import { assPlugin, srtPlugin, subtitlePlugin, webVttPlugin } from "@subtitle/platform";

import { editorPlugin } from "./editor-plugin";
import { editorReactPlugin } from "./editor-react-plugin";
import { timelinePlugin } from "./timeline-plugin";
import { timelineReactPlugin } from "./timeline-react-plugin";

/** Creates and initializes one isolated editor platform instance. */
export const createEditorPlatform = async () => {
  const platform = createPlatform({
    plugins: [
      editorReactPlugin,
      editorPlugin,
      timelineReactPlugin,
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
  await dock.runtime.workspaces.get(platform.plugins.get(editorPlugin).workspace).show();
  return platform;
};
