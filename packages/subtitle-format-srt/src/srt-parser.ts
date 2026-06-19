import {
  createSubtitleDocument,
  createSubtitleTrack,
  emptySubtitleExtensions,
  subtitleCueId,
  subtitleDocumentId,
  subtitleTrackId,
  type SubtitleCue,
  type SubtitleDiagnostic,
  type SubtitleDocument,
} from "@subtitle/core";
import { detectSubtitleLineEnding, type SubtitleInput } from "@subtitle/format-api";

import { parseSrtContent } from "./srt-content";
import { parseSrtTimestamp } from "./srt-time";
import type { SrtImportOptions, SrtSourceState } from "./srt-types";

/** Internal parser output before it is wrapped by the format API. */
export interface ParsedSrt {
  readonly document: SubtitleDocument;
  readonly state: SrtSourceState;
  readonly diagnostics: readonly SubtitleDiagnostic[];
  readonly lineEnding: "lf" | "crlf";
}

const timingLine = (line: string): { readonly start: string; readonly end: string } | undefined => {
  const arrow = line.indexOf("-->");
  if (arrow < 0) return undefined;
  const start = line.slice(0, arrow).trim();
  const end = line
    .slice(arrow + 3)
    .trim()
    .split(/\s+/, 1)[0];
  return end ? { start, end } : undefined;
};

/** Decodes and parses SubRip with block-level malformed-cue recovery. */
export const parseSrt = (input: SubtitleInput, options: SrtImportOptions = {}): ParsedSrt => {
  const text = new TextDecoder("utf-8").decode(input.bytes).replace(/^\uFEFF/, "");
  const lineEnding = detectSubtitleLineEnding(text);
  const lines = text.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  const diagnostics: SubtitleDiagnostic[] = [];
  const cues: SubtitleCue[] = [];
  const cueNumbers: number[] = [];
  const nonStandardTags = new Set<string>();
  let lineIndex = 0;

  while (lineIndex < lines.length) {
    while (lineIndex < lines.length && lines[lineIndex]!.trim() === "") lineIndex++;
    if (lineIndex >= lines.length) break;
    const blockStart = lineIndex;
    let cueNumber: number | undefined;
    if (/^\d+$/.test(lines[lineIndex]!.trim())) {
      cueNumber = Number(lines[lineIndex]!.trim());
      lineIndex++;
    }
    const parsedTiming = timingLine(lines[lineIndex] ?? "");
    if (!parsedTiming) {
      diagnostics.push({
        code: "srt-malformed-cue",
        severity: "warning",
        message: `Skipped malformed SRT block at line ${blockStart + 1}.`,
        location: { sourceLine: blockStart + 1 },
      });
      while (lineIndex < lines.length && lines[lineIndex]!.trim() !== "") lineIndex++;
      continue;
    }
    const start = parseSrtTimestamp(parsedTiming.start);
    const end = parseSrtTimestamp(parsedTiming.end);
    lineIndex++;
    const textLines: string[] = [];
    while (lineIndex < lines.length && lines[lineIndex]!.trim() !== "") {
      textLines.push(lines[lineIndex]!);
      lineIndex++;
    }
    if (start === undefined || end === undefined || end <= start) {
      diagnostics.push({
        code: "srt-invalid-timing",
        severity: "warning",
        message: `Skipped cue with invalid timing at line ${blockStart + 1}.`,
        location: { sourceLine: blockStart + 1 },
      });
      continue;
    }
    const parsedContent = parseSrtContent(textLines);
    parsedContent.nonStandardTags.forEach((tag) => nonStandardTags.add(tag));
    const ordinal = cues.length + 1;
    cues.push({
      id: subtitleCueId(`srt-cue-${cueNumber ?? ordinal}-${ordinal}`),
      timing: { start, end },
      payload: { type: "rich-text", content: parsedContent.content },
      settings: {},
      styleIds: [],
      metadata: {},
      extensions: emptySubtitleExtensions(),
    });
    cueNumbers.push(cueNumber ?? ordinal);
  }

  return {
    document: createSubtitleDocument({
      id: subtitleDocumentId(input.fileName ?? "srt-document"),
      metadata: {},
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("srt-track"),
          kind: "subtitles",
          language: options.language,
          cues,
        }),
      ],
    }),
    state: {
      originalCueNumbers: Object.freeze(cueNumbers),
      nonStandardTags: nonStandardTags.size > 0 ? Object.freeze([...nonStandardTags]) : undefined,
    },
    diagnostics: Object.freeze(diagnostics),
    lineEnding,
  };
};
