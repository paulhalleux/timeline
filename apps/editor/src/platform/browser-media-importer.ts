import type { MediaImportInput, SubtitleMediaImporter } from "@ptl/subtitle-editor-core";

const createPeaks = (length = 2_000): Float32Array =>
  Float32Array.from({ length }, (_, index) => {
    const carrier = Math.sin(index * 0.071) * 0.45;
    const detail = Math.sin(index * 0.019) * 0.25;
    return Math.min(1, Math.abs(carrier + detail) + 0.08);
  });

/** Browser-file media importer used until decoded waveform extraction is added. */
export const browserMediaImporter: SubtitleMediaImporter = {
  id: "editor.browser-media",
  accepts: ["audio", "video"],
  async import(input: MediaImportInput) {
    return {
      id: input.name,
      name: input.name,
      kind: input.type.startsWith("video/") ? "video" : "audio",
      durationMs: 60_000,
      url: input.url,
      waveformPeaks: createPeaks(),
    };
  },
};
