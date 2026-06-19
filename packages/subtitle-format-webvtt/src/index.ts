import {
  createSubtitleDocument,
  createSubtitleExtension,
  createSubtitleTrack,
  emptySubtitleExtensions,
  getSubtitleExtension,
  microseconds,
  setSubtitleExtension,
  subtitleCueId,
  subtitleDocumentId,
  subtitleRegionId,
  subtitleTrackId,
  type CueContentNode,
  type CuePresentationSettings,
  type SubtitleCue,
  type SubtitleDiagnostic,
  type SubtitleDocument,
  type SubtitleFeatureLoss,
  type SubtitleRegion,
  type SubtitleTime,
} from "@subtitle/core";
import {
  detectSubtitleLineEnding,
  subtitleFileExtension,
  type SubtitleExportAnalysis,
  type SubtitleFormat,
} from "@subtitle/format-api";

/** WebVTT cue details that do not map losslessly to canonical fields. */
export interface WebVttCueExtension {
  readonly identifier?: string;
  readonly rawSettings: readonly string[];
  readonly classes: readonly string[];
}

/** Typed token used to preserve native WebVTT cue details. */
export const webVttCueExtension =
  createSubtitleExtension<WebVttCueExtension>("subtitle.webvtt.cue");

/** Preserved NOTE block. */
export interface WebVttNoteBlock {
  readonly text: string;
}

/** Source details retained for same-format WebVTT export. */
export interface WebVttSourceState {
  readonly headerMetadata: readonly string[];
  readonly notes: readonly WebVttNoteBlock[];
  readonly styleBlocks: readonly string[];
  readonly originalBlockOrder: readonly string[];
}

/** WebVTT import options. */
export interface WebVttImportOptions {
  readonly language?: string;
}

/** WebVTT export options. */
export interface WebVttExportOptions {
  readonly lineEnding?: "lf" | "crlf";
}

const parseTimestamp = (value: string): SubtitleTime | undefined => {
  const match = value.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)\.(\d{3})$/);
  if (!match) return undefined;
  return microseconds(
    ((Number(match[1] ?? 0) * 3_600 + Number(match[2]) * 60 + Number(match[3])) * 1_000 +
      Number(match[4])) *
      1_000,
  );
};

const printTimestamp = (value: SubtitleTime): string => {
  const milliseconds = Math.max(0, Math.round(Number(value) / 1_000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1_000);
  const fraction = milliseconds % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(fraction).padStart(3, "0")}`;
};

const decodeEntities = (value: string): string =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll("&nbsp;", "\u00a0")
    .replaceAll("&lrm;", "\u200e")
    .replaceAll("&rlm;", "\u200f");

const parseContent = (
  value: string,
): {
  readonly content: readonly CueContentNode[];
  readonly classes: readonly string[];
} => {
  const classes = new Set<string>();
  const nodes: CueContentNode[] = [];
  let offset = 0;
  for (const match of value.matchAll(
    /<v\s+([^>]+)>([\s\S]*?)<\/v>|<c(?:\.([^>]+))?>([\s\S]*?)<\/c>|<ruby>([\s\S]*?)<rt>([\s\S]*?)<\/rt><\/ruby>|<(\d{1,2}:\d{2}(?::\d{2})?\.\d{3})>|<br\s*\/?>/gi,
  )) {
    if (match.index! > offset) {
      nodes.push({
        type: "text",
        value: decodeEntities(value.slice(offset, match.index)),
      });
    }
    if (match[1] !== undefined) {
      nodes.push({
        type: "voice",
        name: match[1].trim(),
        children: [{ type: "text", value: decodeEntities(match[2] ?? "") }],
      });
    } else if (match[3] !== undefined || match[4] !== undefined) {
      const names = (match[3] ?? "").split(".").filter(Boolean);
      names.forEach((name) => classes.add(name));
      nodes.push({
        type: "span",
        style: {},
        styleIds: [],
        children: [{ type: "text", value: decodeEntities(match[4] ?? "") }],
      });
    } else if (match[5] !== undefined) {
      nodes.push({
        type: "ruby",
        base: [{ type: "text", value: decodeEntities(match[5]) }],
        annotation: [{ type: "text", value: decodeEntities(match[6] ?? "") }],
      });
    } else if (match[7] !== undefined) {
      const time = parseTimestamp(match[7]);
      if (time !== undefined) {
        nodes.push({ type: "timed", offset: time, children: [] });
      }
    } else {
      nodes.push({ type: "line-break" });
    }
    offset = match.index! + match[0].length;
  }
  if (offset < value.length) {
    nodes.push({ type: "text", value: decodeEntities(value.slice(offset)) });
  }
  return { content: Object.freeze(nodes), classes: Object.freeze([...classes]) };
};

const printContent = (nodes: readonly CueContentNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") {
        return node.value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      }
      if (node.type === "line-break") return "\n";
      if (node.type === "voice") {
        return `<v ${node.name}>${printContent(node.children)}</v>`;
      }
      if (node.type === "ruby") {
        return `<ruby>${printContent(node.base)}<rt>${printContent(node.annotation)}</rt></ruby>`;
      }
      if (node.type === "timed") {
        return `<${printTimestamp(node.offset)}>${printContent(node.children)}`;
      }
      return printContent(node.children);
    })
    .join("");

const parseSettings = (values: readonly string[]): CuePresentationSettings => {
  const settings: {
    horizontalAlign?: "start" | "center" | "end";
    position?: CuePresentationSettings["position"];
  } = {};
  for (const value of values) {
    const [name, raw] = value.split(":", 2);
    if (name === "align" && ["start", "center", "end"].includes(raw ?? "")) {
      settings.horizontalAlign = raw as "start" | "center" | "end";
    }
    if (name === "position" && raw?.endsWith("%")) {
      settings.position = { x: { value: Number(raw.slice(0, -1)), unit: "%" } };
    }
  }
  return settings;
};

const parseRegion = (lines: readonly string[], index: number): SubtitleRegion => {
  const values = new Map(
    lines
      .flatMap((line) => line.trim().split(/\s+/))
      .map((entry) => entry.split("=", 2) as [string, string]),
  );
  return {
    id: subtitleRegionId(values.get("id") ?? `webvtt-region-${index}`),
    extensions: emptySubtitleExtensions(),
  };
};

/** Parses WebVTT blocks into a canonical document and preserved source state. */
export const parseWebVtt = (
  bytes: Uint8Array,
  fileName?: string,
  options: WebVttImportOptions = {},
) => {
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
  const normalized = text.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  const blocks = normalized.split(/\n{2,}/);
  const diagnostics: SubtitleDiagnostic[] = [];
  const cues: SubtitleCue[] = [];
  const notes: WebVttNoteBlock[] = [];
  const styleBlocks: string[] = [];
  const regions: SubtitleRegion[] = [];
  const order: string[] = [];
  const header = blocks.shift() ?? "";
  const headerLines = header.split("\n");
  if (!headerLines[0]?.startsWith("WEBVTT")) {
    diagnostics.push({
      code: "webvtt-missing-header",
      severity: "error",
      message: "WebVTT input must begin with a WEBVTT header.",
    });
  }
  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines[0]?.startsWith("NOTE")) {
      notes.push({ text: lines.join("\n").slice(4).trim() });
      order.push(`note:${notes.length - 1}`);
      continue;
    }
    if (lines[0] === "STYLE") {
      styleBlocks.push(lines.slice(1).join("\n"));
      order.push(`style:${styleBlocks.length - 1}`);
      continue;
    }
    if (lines[0] === "REGION") {
      regions.push(parseRegion(lines.slice(1), regions.length));
      order.push(`region:${regions.length - 1}`);
      continue;
    }
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0) {
      diagnostics.push({
        code: "webvtt-malformed-block",
        severity: "warning",
        message: "Skipped a malformed WebVTT block.",
      });
      continue;
    }
    const identifier = timingIndex > 0 ? lines[0] : undefined;
    const timingParts = lines[timingIndex]!.split(/\s+-->\s+/);
    const right = timingParts[1]?.trim().split(/\s+/) ?? [];
    const start = parseTimestamp(timingParts[0]!.trim());
    const end = parseTimestamp(right[0] ?? "");
    if (start === undefined || end === undefined || end <= start) {
      diagnostics.push({
        code: "webvtt-invalid-timing",
        severity: "warning",
        message: "Skipped a WebVTT cue with invalid timing.",
      });
      continue;
    }
    const rawSettings = right.slice(1);
    const parsed = parseContent(lines.slice(timingIndex + 1).join("\n"));
    cues.push({
      id: subtitleCueId(identifier || `webvtt-cue-${cues.length + 1}`),
      timing: { start, end },
      payload: { type: "rich-text", content: parsed.content },
      settings: parseSettings(rawSettings),
      styleIds: [],
      metadata: {},
      extensions: setSubtitleExtension(emptySubtitleExtensions(), webVttCueExtension, {
        identifier,
        rawSettings,
        classes: parsed.classes,
      }),
    });
    order.push(`cue:${cues.length - 1}`);
  }
  return {
    document: createSubtitleDocument({
      id: subtitleDocumentId(fileName ?? "webvtt-document"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("webvtt-track"),
          kind: "subtitles",
          language: options.language,
          cues,
        }),
      ],
      regions,
    }),
    sourceState: {
      headerMetadata: Object.freeze(headerLines.slice(1)),
      notes: Object.freeze(notes),
      styleBlocks: Object.freeze(styleBlocks),
      originalBlockOrder: Object.freeze(order),
    } satisfies WebVttSourceState,
    diagnostics: Object.freeze(diagnostics),
    lineEnding: detectSubtitleLineEnding(text),
  };
};

const analyzeWebVttExport = (document: SubtitleDocument): SubtitleExportAnalysis => {
  const losses: SubtitleFeatureLoss[] = [];
  if (document.tracks.length > 1) {
    losses.push({
      feature: "multiple-tracks",
      behavior: "removed",
      message: "WebVTT export writes only the first subtitle track.",
    });
  }
  if (document.attachments.length > 0) {
    losses.push({
      feature: "attachments",
      behavior: "removed",
      message: "WebVTT cannot serialize subtitle attachments.",
    });
  }
  return { supported: true, diagnostics: [], losses };
};

/** Complete platform-independent WebVTT format implementation. */
export const webVttFormat: SubtitleFormat<
  WebVttImportOptions,
  WebVttExportOptions,
  WebVttSourceState
> = {
  id: "webvtt",
  name: "WebVTT",
  extensions: ["vtt"],
  mimeTypes: ["text/vtt"],
  capabilities: {
    multipleTracks: false,
    cueIdentifiers: true,
    inlineStyles: true,
    positioning: true,
    regions: true,
    namedStyles: false,
    ruby: true,
    voices: true,
    timedContent: true,
    images: false,
    nativeExtensionIds: [webVttCueExtension.id],
  },
  async detect(input) {
    const header = new TextDecoder().decode(input.bytes.slice(0, 64)).replace(/^\uFEFF/, "");
    const extension = subtitleFileExtension(input.fileName);
    const confidence = header.startsWith("WEBVTT") ? 1 : extension === "vtt" ? 0.65 : 0;
    return { detected: confidence > 0, confidence, diagnostics: [] };
  },
  async parse(input, options = {}) {
    const parsed = parseWebVtt(input.bytes, input.fileName, options);
    return {
      document: parsed.document,
      source: {
        formatId: "webvtt",
        fileName: input.fileName,
        encoding: "utf-8",
        lineEnding: parsed.lineEnding,
        formatState: parsed.sourceState,
      },
      diagnostics: parsed.diagnostics,
    };
  },
  analyzeExport: analyzeWebVttExport,
  async serialize(input, options = {}) {
    const analysis = analyzeWebVttExport(input.document);
    const separator = (options.lineEnding ?? input.source?.lineEnding) === "crlf" ? "\r\n" : "\n";
    const state = input.source?.formatState;
    const blocks: string[] = [];
    state?.notes.forEach((note) => blocks.push(`NOTE ${note.text}`));
    state?.styleBlocks.forEach((style) => blocks.push(`STYLE${separator}${style}`));
    input.document.regions.forEach((region) => blocks.push(`REGION${separator}id=${region.id}`));
    input.document.tracks[0]?.cues.forEach((cue) => {
      const extension = getSubtitleExtension(cue.extensions, webVttCueExtension);
      blocks.push(
        [
          extension?.identifier,
          `${printTimestamp(cue.timing.start)} --> ${printTimestamp(cue.timing.end)} ${extension?.rawSettings.join(" ") ?? ""}`.trim(),
          printContent(cue.payload.content),
        ]
          .filter((line) => line !== undefined)
          .join(separator),
      );
    });
    const metadata = state?.headerMetadata.join(separator) ?? "";
    const header = `WEBVTT${metadata ? separator + metadata : ""}`;
    return {
      bytes: new TextEncoder().encode(
        `${header}${separator}${separator}${blocks.join(separator + separator)}${separator}`,
      ),
      mimeType: "text/vtt",
      fileExtension: "vtt",
      diagnostics: analysis.diagnostics,
      losses: analysis.losses,
    };
  },
};
