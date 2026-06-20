import { createPlugin } from "@ptl/platform-core";

import { inspectorPlugin } from "./inspector-plugin";
import { AssCueInspector } from "@/components/tools/ass-cue-inspector";

/** Contributes ASS/SSA-native event fields to the Inspector. */
export const assInspectorPlugin = createPlugin({
  id: "editor.inspector.ass",
  dependencies: [inspectorPlugin] as const,
  setup({ dependencies, extensions }) {
    const inspector = dependencies.get(inspectorPlugin);
    extensions.contribute(inspector.sections, {
      id: "inspector.ass.cue",
      order: 100,
      applies: ({ formatId }) => formatId === "ass",
      component: AssCueInspector,
    });
    return { expose: {} };
  },
});
