import { createPlugin } from "@ptl/platform-core";
import { webVttFormat } from "@subtitle/format-webvtt";

import { subtitlePlugin } from "./subtitle-plugin";

/** Contributes the independent WebVTT format to the subtitle platform bridge. */
export const webVttPlugin = createPlugin({
  id: "subtitle.format.webvtt",
  dependencies: [subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const subtitle = dependencies.get(subtitlePlugin);
    extensions.contribute(subtitle.formats, webVttFormat);
    return { expose: { format: webVttFormat } };
  },
});
