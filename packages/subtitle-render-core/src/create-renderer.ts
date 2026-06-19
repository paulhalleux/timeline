import type { SubtitleDocument } from "@subtitle/core";

import { createSubtitleRenderIndex } from "./render-index";
import { planSubtitleScene } from "./render-planner";
import type {
  SubtitleDocumentChange,
  SubtitleRenderExtension,
  SubtitleRenderer,
  SubtitleRendererCapabilities,
} from "./render-types";

/** Construction options for the generic renderer-neutral planner. */
export interface SubtitleRendererOptions {
  readonly extensions?: readonly SubtitleRenderExtension[];
  readonly capabilities?: Partial<SubtitleRendererCapabilities>;
}

/** Creates a renderer-neutral canonical subtitle planner. */
export const createSubtitleRenderer = (
  options: SubtitleRendererOptions = {},
): SubtitleRenderer => ({
  capabilities: {
    text: true,
    ruby: true,
    verticalText: true,
    images: false,
    drawings: false,
    clipping: false,
    animations: true,
    approximateMeasurement: true,
    extensionIds: Object.freeze(
      options.extensions?.map((extension) => extension.extensionId) ?? [],
    ),
    ...options.capabilities,
  },
  createScene(input) {
    const index = createSubtitleRenderIndex(input.document);
    const active = index
      .query(input.time)
      .filter(
        (entry) => !input.settings.trackIds || input.settings.trackIds.includes(entry.trackId),
      );
    const planned = planSubtitleScene(input, active, options.extensions ?? []);
    return Object.freeze({
      viewport: Object.freeze({ ...input.viewport }),
      nodes: planned.nodes,
      diagnostics: planned.diagnostics,
    });
  },
});

/** Cached render session that retains its active-cue index across frames. */
export interface SubtitleRenderSession {
  readonly renderer: SubtitleRenderer;
  render(
    input: Omit<Parameters<SubtitleRenderer["createScene"]>[0], "document">,
  ): ReturnType<SubtitleRenderer["createScene"]>;
  updateDocument(document: SubtitleDocument, change?: SubtitleDocumentChange): void;
}

/** Creates a playback-oriented render session with reusable indexing. */
export const createSubtitleRenderSession = (options: {
  readonly document: SubtitleDocument;
  readonly renderer: SubtitleRenderer;
}): SubtitleRenderSession => {
  let document = options.document;
  let index = createSubtitleRenderIndex(document);
  return {
    renderer: options.renderer,
    render(input) {
      const active = index
        .query(input.time)
        .filter(
          (entry) => !input.settings.trackIds || input.settings.trackIds.includes(entry.trackId),
        );
      const planned = planSubtitleScene({ ...input, document }, active, []);
      return {
        viewport: input.viewport,
        nodes: planned.nodes,
        diagnostics: planned.diagnostics,
      };
    },
    updateDocument(nextDocument, change) {
      const normalizedChange: SubtitleDocumentChange = change ?? {
        addedCueIds: [],
        removedCueIds: [],
        timingChangedCueIds: [],
        contentChangedCueIds: [],
        styleChangedIds: [],
      };
      index = index.update(nextDocument, normalizedChange);
      document = nextDocument;
    },
  };
};
