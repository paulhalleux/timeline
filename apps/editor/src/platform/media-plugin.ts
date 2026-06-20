import { createPlugin } from "@ptl/platform-core";
import { subtitlePlugin } from "@subtitle/platform";

import { browserMediaImporter } from "./browser-media-importer";

/** Contributes browser media inspection, conversion, and URL ownership. */
export const mediaPlugin = createPlugin({
  id: "editor.media",
  dependencies: [subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const subtitle = dependencies.get(subtitlePlugin);
    extensions.contribute(subtitle.mediaImporters, browserMediaImporter);
    return { expose: {} };
  },
});
