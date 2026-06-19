import {
  cueContentToPlainText,
  type CueContentNode,
  type SubtitleDocument,
  type SubtitleFeatureLoss,
} from "@subtitle/core";
import {
  subtitleFileExtension,
  type SubtitleExportAnalysis,
  type SubtitleFormat,
} from "@subtitle/format-api";

import { printSrtContent } from "./srt-content";
import { parseSrt } from "./srt-parser";
import { printSrtTimestamp } from "./srt-time";
import type { SrtExportOptions, SrtImportOptions, SrtSourceState } from "./srt-types";

const contentFeatures = (nodes: readonly CueContentNode[], features: Set<string>): void => {
  for (const node of nodes) {
    if (node.type === "ruby") {
      features.add("ruby");
      contentFeatures(node.base, features);
      contentFeatures(node.annotation, features);
    } else if (node.type === "voice") {
      features.add("voices");
      contentFeatures(node.children, features);
    } else if (node.type === "timed") {
      features.add("timed-content");
      contentFeatures(node.children, features);
    } else if (node.type === "extension") {
      features.add("content-extensions");
      contentFeatures(node.children, features);
    } else if (node.type === "span") {
      if (
        node.style.backgroundColor ||
        node.style.fontFamily ||
        node.style.fontSize ||
        node.style.opacity !== undefined ||
        node.style.strikeThrough
      ) {
        features.add("unsupported-inline-styles");
      }
      if (node.styleIds.length > 0) features.add("named-styles");
      contentFeatures(node.children, features);
    }
  }
};

/** Reports every canonical feature that SubRip cannot preserve exactly. */
export const analyzeSrtExport = (
  document: SubtitleDocument,
  options: SrtExportOptions = {},
): SubtitleExportAnalysis => {
  const features = new Set<string>();
  if (document.tracks.length > 1) features.add("multiple-tracks");
  if (document.styles.length > 0) features.add("named-styles");
  if (document.regions.length > 0) features.add("regions");
  if (document.attachments.length > 0) features.add("images-or-attachments");
  for (const track of document.tracks) {
    for (const cue of track.cues) {
      if (
        cue.regionId ||
        cue.settings.horizontalAlign ||
        cue.settings.verticalAlign ||
        cue.settings.position ||
        cue.settings.size ||
        cue.settings.writingMode
      ) {
        features.add("positioning");
      }
      if (cue.styleIds.length > 0) features.add("named-styles");
      contentFeatures(cue.payload.content, features);
    }
  }
  const losses: SubtitleFeatureLoss[] = [...features].map((feature) => ({
    feature,
    behavior:
      feature === "ruby" || feature === "voices" || feature === "timed-content"
        ? "flattened"
        : "removed",
    message: `SubRip cannot preserve ${feature.replaceAll("-", " ")} exactly.`,
  }));
  const strict = options.unsupportedStyleBehavior === "error";
  return {
    supported: !(strict && losses.length > 0),
    diagnostics:
      strict && losses.length > 0
        ? [
            {
              code: "srt-lossy-export-blocked",
              severity: "error",
              message: "SubRip export was blocked because unsupported features exist.",
            },
          ]
        : [],
    losses: Object.freeze(losses),
  };
};

/** Complete platform-independent SubRip format implementation. */
export const srtFormat: SubtitleFormat<SrtImportOptions, SrtExportOptions, SrtSourceState> = {
  id: "srt",
  name: "SubRip",
  extensions: ["srt"],
  mimeTypes: ["application/x-subrip", "text/srt", "text/plain"],
  capabilities: {
    multipleTracks: false,
    cueIdentifiers: false,
    inlineStyles: true,
    positioning: false,
    regions: false,
    namedStyles: false,
    ruby: false,
    voices: false,
    timedContent: false,
    images: false,
    nativeExtensionIds: [],
  },
  async detect(input) {
    const extension = subtitleFileExtension(input.fileName);
    const sample = new TextDecoder().decode(input.bytes.slice(0, 4096));
    const hasTiming = sample.split(/\r?\n/).some((line) => line.includes("-->"));
    const confidence = extension === "srt" ? (hasTiming ? 1 : 0.7) : hasTiming ? 0.75 : 0;
    return { detected: confidence > 0, confidence, diagnostics: [] };
  },
  async parse(input, options = {}) {
    const parsed = parseSrt(input, options);
    return {
      document: parsed.document,
      source: {
        formatId: "srt",
        fileName: input.fileName,
        encoding: "utf-8",
        lineEnding: parsed.lineEnding,
        formatState: parsed.state,
      },
      diagnostics: parsed.diagnostics,
    };
  },
  analyzeExport: analyzeSrtExport,
  async serialize(input, options = {}) {
    const analysis = analyzeSrtExport(input.document, options);
    if (!analysis.supported) {
      return {
        bytes: new Uint8Array(),
        mimeType: "application/x-subrip",
        fileExtension: "srt",
        diagnostics: analysis.diagnostics,
        losses: analysis.losses,
      };
    }
    const track = input.document.tracks[0];
    const cueNumbers = input.source?.formatState?.originalCueNumbers ?? [];
    const lineEnding = options.lineEnding ?? input.source?.lineEnding ?? "lf";
    const separator = lineEnding === "crlf" ? "\r\n" : "\n";
    const blocks =
      track?.cues.map((cue, index) => {
        const number =
          options.renumberCues === false ? (cueNumbers[index] ?? index + 1) : index + 1;
        return [
          String(number),
          `${printSrtTimestamp(cue.timing.start)} --> ${printSrtTimestamp(cue.timing.end)}`,
          printSrtContent(cue.payload.content) || cueContentToPlainText(cue.payload.content),
        ].join(separator);
      }) ?? [];
    return {
      bytes: new TextEncoder().encode(`${blocks.join(separator + separator)}${separator}`),
      mimeType: "application/x-subrip",
      fileExtension: "srt",
      diagnostics: analysis.diagnostics,
      losses: analysis.losses,
    };
  },
};
