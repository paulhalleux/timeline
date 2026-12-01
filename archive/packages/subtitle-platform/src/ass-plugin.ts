import { createPlugin } from "@ptl/platform-core";
import { assFormat } from "@subtitle/format-ass";

import { subtitlePlugin } from "./subtitle-plugin";

/** Contributes the independent ASS/SSA format to the subtitle platform bridge. */
export const assPlugin = createPlugin({
  id: "subtitle.format.ass",
  dependencies: [subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const subtitle = dependencies.get(subtitlePlugin);
    extensions.contribute(subtitle.formats, assFormat);
    return { expose: { format: assFormat } };
  },
});
