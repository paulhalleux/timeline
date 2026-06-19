import {
  createSubtitleDocument,
  createSubtitleExtension,
  createSubtitleTrack,
  emptySubtitleExtensions,
  getSubtitleExtension,
  microseconds,
  setSubtitleExtension,
  subtitleColor,
  subtitleCueId,
  subtitleDocumentId,
  subtitleStyleId,
  subtitleTrackId,
  type CueContentNode,
  type SubtitleAttachment,
  type SubtitleCue,
  type SubtitleDiagnostic,
  type SubtitleDocument,
  type SubtitleFeatureLoss,
  type SubtitleStyle,
  type SubtitleTime,
} from "@subtitle/core";
import {
  detectSubtitleLineEnding,
  subtitleFileExtension,
  type SubtitleExportAnalysis,
  type SubtitleFormat,
} from "@subtitle/format-api";

/** ASS margin values preserved on dialogue events. */
export interface AssMargins {
  readonly left: number;
  readonly right: number;
  readonly vertical: number;
}

/** Parsed native override token retained for advanced ASS rendering. */
export interface AssOverrideNode {
  readonly raw: string;
  readonly name?: string;
  readonly value?: string;
}

/** Native ASS event details that remain format-specific. */
export interface AssCueExtension {
  readonly layer: number;
  readonly actor?: string;
  readonly margins?: AssMargins;
  readonly effect?: string;
  readonly styleName?: string;
  readonly comment: boolean;
  readonly overrideAst: readonly AssOverrideNode[];
  readonly originalText: string;
}

/** Typed token preserving native ASS event richness. */
export const assCueExtension = createSubtitleExtension<AssCueExtension>("subtitle.ass.cue");

/** Source state required for high-fidelity ASS export. */
export interface AssSourceState {
  readonly scriptInfo: Readonly<Record<string, string>>;
  readonly styleFormat: readonly string[];
  readonly eventFormat: readonly string[];
  readonly unknownSections: Readonly<Record<string, readonly string[]>>;
}

/** ASS import options. */
export interface AssImportOptions {
  readonly language?: string;
}

/** ASS export options. */
export interface AssExportOptions {
  readonly lineEnding?: "lf" | "crlf";
}

const parseTime = (value: string): SubtitleTime | undefined => {
  const match = value.trim().match(/^(\d+):([0-5]\d):([0-5]\d)[.:](\d{2})$/);
  if (!match) return undefined;
  return microseconds(
    ((Number(match[1]) * 3_600 + Number(match[2]) * 60 + Number(match[3])) * 100 +
      Number(match[4])) *
      10_000,
  );
};

const printTime = (value: SubtitleTime): string => {
  const centiseconds = Math.max(0, Math.round(Number(value) / 10_000));
  const hours = Math.floor(centiseconds / 360_000);
  const minutes = Math.floor((centiseconds % 360_000) / 6_000);
  const seconds = Math.floor((centiseconds % 6_000) / 100);
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds % 100).padStart(2, "0")}`;
};

const splitFields = (value: string, fieldCount: number): readonly string[] => {
  const fields: string[] = [];
  let rest = value;
  for (let index = 0; index < fieldCount - 1; index++) {
    const comma = rest.indexOf(",");
    if (comma < 0) break;
    fields.push(rest.slice(0, comma).trim());
    rest = rest.slice(comma + 1);
  }
  fields.push(rest);
  return fields;
};

const parseAssColor = (value: string) => {
  const match = value.match(/&H(?:[0-9A-F]{2})?([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})/i);
  return match ? subtitleColor(`#${match[3]}${match[2]}${match[1]}`) : undefined;
};

const parseOverrideAst = (text: string): readonly AssOverrideNode[] =>
  Object.freeze(
    [...text.matchAll(/\{([^}]*)\}/g)].flatMap((block) =>
      [...(block[1] ?? "").matchAll(/\\([a-z]+)([^\\}]*)/gi)].map((tag) => ({
        raw: tag[0],
        name: tag[1]?.toLowerCase(),
        value: tag[2]?.trim(),
      })),
    ),
  );

const contentFromAss = (
  text: string,
  overrides: readonly AssOverrideNode[],
): readonly CueContentNode[] => {
  const style = {
    bold: overrides.some((tag) => tag.name === "b" && tag.value !== "0"),
    italic: overrides.some((tag) => tag.name === "i" && tag.value !== "0"),
    underline: overrides.some((tag) => tag.name === "u" && tag.value !== "0"),
    foregroundColor: overrides
      .filter((tag) => tag.name === "c" || tag.name === "1c")
      .map((tag) => parseAssColor(tag.value ?? ""))
      .find((color) => color !== undefined),
  };
  const visible = text.replaceAll(/\{[^}]*\}/g, "");
  const children: CueContentNode[] = [];
  visible.split(/(\\N|\\n)/).forEach((part) => {
    if (part === "\\N" || part === "\\n") children.push({ type: "line-break" });
    else if (part) children.push({ type: "text", value: part.replaceAll("\\h", "\u00a0") });
  });
  return Object.values(style).some(Boolean)
    ? [{ type: "span", style, styleIds: [], children }]
    : children;
};

const parseStyle = (fields: Readonly<Record<string, string>>): SubtitleStyle => ({
  id: subtitleStyleId(fields.name || "Default"),
  name: fields.name || "Default",
  declarations: {
    bold: Number(fields.bold) !== 0,
    italic: Number(fields.italic) !== 0,
    underline: Number(fields.underline) !== 0,
    foregroundColor: parseAssColor(fields.primarycolour ?? ""),
    fontFamily: fields.fontname,
    fontSize: fields.fontsize ? { value: Number(fields.fontsize), unit: "px" } : undefined,
  },
  extensions: emptySubtitleExtensions(),
});

const mapFields = (
  names: readonly string[],
  values: readonly string[],
): Readonly<Record<string, string>> =>
  Object.fromEntries(names.map((name, index) => [name.toLowerCase(), values[index]?.trim() ?? ""]));

/** Parses ASS/SSA sections, styles, events, attachments, and override tags. */
export const parseAss = (bytes: Uint8Array, fileName?: string, options: AssImportOptions = {}) => {
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
  const lines = text.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  const diagnostics: SubtitleDiagnostic[] = [];
  const scriptInfo: Record<string, string> = {};
  const unknownSections: Record<string, string[]> = {};
  const styles: SubtitleStyle[] = [];
  const cues: SubtitleCue[] = [];
  const attachments: SubtitleAttachment[] = [];
  let section = "";
  let styleFormat: readonly string[] = [];
  let eventFormat: readonly string[] = [];

  for (const line of lines) {
    const sectionMatch = line.match(/^\[([^\]]+)]$/);
    if (sectionMatch) {
      section = sectionMatch[1]!.toLowerCase();
      continue;
    }
    if (!line.trim() || line.trimStart().startsWith(";")) continue;
    if (section === "script info") {
      const separator = line.indexOf(":");
      if (separator > 0) {
        scriptInfo[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
      }
      continue;
    }
    if (section.includes("styles")) {
      if (/^Format:/i.test(line)) {
        styleFormat = line
          .slice(line.indexOf(":") + 1)
          .split(",")
          .map((field) => field.trim());
      } else if (/^Style:/i.test(line) && styleFormat.length > 0) {
        styles.push(
          parseStyle(
            mapFields(
              styleFormat,
              splitFields(line.slice(line.indexOf(":") + 1), styleFormat.length),
            ),
          ),
        );
      }
      continue;
    }
    if (section === "events") {
      if (/^Format:/i.test(line)) {
        eventFormat = line
          .slice(line.indexOf(":") + 1)
          .split(",")
          .map((field) => field.trim());
        continue;
      }
      const kind = line.match(/^(Dialogue|Comment):/i)?.[1]?.toLowerCase();
      if (!kind || eventFormat.length === 0) continue;
      const fields = mapFields(
        eventFormat,
        splitFields(line.slice(line.indexOf(":") + 1), eventFormat.length),
      );
      const start = parseTime(fields.start ?? "");
      const end = parseTime(fields.end ?? "");
      if (start === undefined || end === undefined || end <= start) {
        diagnostics.push({
          code: "ass-invalid-event-timing",
          severity: "warning",
          message: "Skipped an ASS event with invalid timing.",
        });
        continue;
      }
      const originalText = fields.text ?? "";
      const overrideAst = parseOverrideAst(originalText);
      const styleId = fields.style ? subtitleStyleId(fields.style) : undefined;
      cues.push({
        id: subtitleCueId(`ass-cue-${cues.length + 1}`),
        timing: { start, end },
        payload: {
          type: "rich-text",
          content: contentFromAss(originalText, overrideAst),
        },
        settings: {},
        styleIds: styleId && styles.some((style) => style.id === styleId) ? [styleId] : [],
        metadata: {},
        extensions: setSubtitleExtension(emptySubtitleExtensions(), assCueExtension, {
          layer: Number(fields.layer ?? fields.marked ?? 0) || 0,
          actor: fields.name || undefined,
          margins: {
            left: Number(fields.marginl) || 0,
            right: Number(fields.marginr) || 0,
            vertical: Number(fields.marginv) || 0,
          },
          effect: fields.effect || undefined,
          styleName: fields.style || undefined,
          comment: kind === "comment",
          overrideAst,
          originalText,
        }),
      });
      continue;
    }
    if (section === "fonts" || section === "graphics") {
      attachments.push({
        id: `${section}-${attachments.length + 1}` as SubtitleAttachment["id"],
        name: line,
        data: line,
        extensions: emptySubtitleExtensions(),
      });
      continue;
    }
    (unknownSections[section] ??= []).push(line);
  }

  return {
    document: createSubtitleDocument({
      id: subtitleDocumentId(fileName ?? "ass-document"),
      metadata: { title: scriptInfo.Title },
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("ass-track"),
          kind: "subtitles",
          language: options.language,
          cues,
        }),
      ],
      styles,
      attachments,
    }),
    sourceState: {
      scriptInfo: Object.freeze(scriptInfo),
      styleFormat: Object.freeze([...styleFormat]),
      eventFormat: Object.freeze([...eventFormat]),
      unknownSections: Object.freeze(unknownSections),
    } satisfies AssSourceState,
    diagnostics: Object.freeze(diagnostics),
    lineEnding: detectSubtitleLineEnding(text),
  };
};

const plainAssText = (nodes: readonly CueContentNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      if (node.type === "line-break") return "\\N";
      if (node.type === "ruby") return plainAssText(node.base);
      return plainAssText(node.children);
    })
    .join("");

const analyzeAssExport = (document: SubtitleDocument): SubtitleExportAnalysis => {
  const losses: SubtitleFeatureLoss[] = [];
  if (document.tracks.length > 1) {
    losses.push({
      feature: "multiple-tracks",
      behavior: "removed",
      message: "ASS export writes only the first subtitle track.",
    });
  }
  return { supported: true, diagnostics: [], losses };
};

/** Complete platform-independent ASS/SSA format implementation. */
export const assFormat: SubtitleFormat<AssImportOptions, AssExportOptions, AssSourceState> = {
  id: "ass",
  name: "Advanced SubStation Alpha",
  extensions: ["ass", "ssa"],
  mimeTypes: ["text/x-ssa", "text/x-ass"],
  capabilities: {
    multipleTracks: false,
    cueIdentifiers: false,
    inlineStyles: true,
    positioning: true,
    regions: false,
    namedStyles: true,
    ruby: false,
    voices: true,
    timedContent: true,
    images: true,
    nativeExtensionIds: [assCueExtension.id],
  },
  async detect(input) {
    const sample = new TextDecoder().decode(input.bytes.slice(0, 4096));
    const extension = subtitleFileExtension(input.fileName);
    const native = /\[Script Info]|\[Events]|\[V4\+? Styles]/i.test(sample);
    const confidence = native ? 1 : extension === "ass" || extension === "ssa" ? 0.65 : 0;
    return { detected: confidence > 0, confidence, diagnostics: [] };
  },
  async parse(input, options = {}) {
    const parsed = parseAss(input.bytes, input.fileName, options);
    return {
      document: parsed.document,
      source: {
        formatId: "ass",
        fileName: input.fileName,
        encoding: "utf-8",
        lineEnding: parsed.lineEnding,
        formatState: parsed.sourceState,
      },
      diagnostics: parsed.diagnostics,
    };
  },
  analyzeExport: analyzeAssExport,
  async serialize(input, options = {}) {
    const analysis = analyzeAssExport(input.document);
    const newline = (options.lineEnding ?? input.source?.lineEnding) === "lf" ? "\n" : "\r\n";
    const scriptInfo = {
      ScriptType: "v4.00+",
      Title: input.document.metadata.title ?? "Untitled",
      ...input.source?.formatState?.scriptInfo,
    };
    const lines = [
      "[Script Info]",
      ...Object.entries(scriptInfo).map(([key, value]) => `${key}: ${value}`),
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname, Fontsize, PrimaryColour, Bold, Italic, Underline",
      ...input.document.styles.map(
        (style) =>
          `Style: ${style.name ?? style.id},${style.declarations.fontFamily ?? "Arial"},${style.declarations.fontSize?.value ?? 20},&H00FFFFFF,${style.declarations.bold ? -1 : 0},${style.declarations.italic ? -1 : 0},${style.declarations.underline ? -1 : 0}`,
      ),
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      ...(input.document.tracks[0]?.cues.map((cue) => {
        const native = getSubtitleExtension(cue.extensions, assCueExtension);
        const text =
          native?.originalText &&
          plainAssText(cue.payload.content) ===
            plainAssText(contentFromAss(native.originalText, native.overrideAst))
            ? native.originalText
            : plainAssText(cue.payload.content);
        return `${native?.comment ? "Comment" : "Dialogue"}: ${native?.layer ?? 0},${printTime(cue.timing.start)},${printTime(cue.timing.end)},${native?.styleName ?? cue.styleIds[0] ?? "Default"},${native?.actor ?? ""},${native?.margins?.left ?? 0},${native?.margins?.right ?? 0},${native?.margins?.vertical ?? 0},${native?.effect ?? ""},${text}`;
      }) ?? []),
    ];
    return {
      bytes: new TextEncoder().encode(`${lines.join(newline)}${newline}`),
      mimeType: "text/x-ass",
      fileExtension: "ass",
      diagnostics: analysis.diagnostics,
      losses: analysis.losses,
    };
  },
};
