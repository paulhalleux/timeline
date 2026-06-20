import { createPlugin } from "@ptl/platform-core";

import { inspectorPlugin } from "./inspector-plugin";
import { WebVttCueInspector } from "@/components/tools/webvtt-cue-inspector";

/** Contributes WebVTT-native cue fields to the Inspector. */
export const webVttInspectorPlugin = createPlugin({
  id: "editor.inspector.webvtt",
  dependencies: [inspectorPlugin] as const,
  setup({ dependencies, extensions }) {
    const inspector = dependencies.get(inspectorPlugin);
    extensions.contribute(inspector.sections, {
      id: "inspector.webvtt.cue",
      order: 100,
      applies: ({ formatId }) => formatId === "webvtt",
      component: WebVttCueInspector,
    });
    return { expose: {} };
  },
});
