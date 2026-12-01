import { createPlugin } from "@ptl/platform-core";
import { srtFormat } from "@subtitle/format-srt";

import { subtitlePlugin } from "./subtitle-plugin";

/** Contributes the independent SubRip format to the subtitle platform bridge. */
export const srtPlugin = createPlugin({
  id: "subtitle.format.srt",
  dependencies: [subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const subtitle = dependencies.get(subtitlePlugin);
    extensions.contribute(subtitle.formats, srtFormat);
    return { expose: { format: srtFormat } };
  },
});
