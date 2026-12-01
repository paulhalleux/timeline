import type { CueContentNode } from "./content";
import { cueContentToPlainText, validateCueContent } from "./content";
import type { SubtitleDiagnostic } from "./diagnostics";
import { emptySubtitleExtensions, type SubtitleExtensionMap } from "./extensions";
import type {
  SubtitleAttachmentId,
  SubtitleCueId,
  SubtitleDocumentId,
  SubtitleRegionId,
  SubtitleStyleId,
  SubtitleTrackId,
} from "./ids";
import type { CuePresentationSettings, SubtitleRegion, SubtitleStyle } from "./styles";
import type { CueTiming } from "./time";

/** Human-readable and source-independent document metadata. */
export interface SubtitleDocumentMetadata {
  readonly title?: string;
  readonly description?: string;
  readonly language?: string;
  readonly createdAt?: string;
  readonly modifiedAt?: string;
  readonly authors?: readonly string[];
}

/** Timed semantic subtitle unit. */
export interface SubtitleCue {
  readonly id: SubtitleCueId;
  readonly timing: CueTiming;
  readonly payload: {
    readonly type: "rich-text";
    readonly content: readonly CueContentNode[];
  };
  readonly settings: CuePresentationSettings;
  readonly styleIds: readonly SubtitleStyleId[];
  readonly regionId?: SubtitleRegionId;
  readonly metadata: Readonly<Record<string, string>>;
  readonly extensions: SubtitleExtensionMap;
}

/** Semantic purpose of a subtitle track. */
export type SubtitleTrackKind = "subtitles" | "captions" | "descriptions" | "metadata";

/** Ordered collection of cues sharing language and purpose. */
export interface SubtitleTrack {
  readonly id: SubtitleTrackId;
  readonly kind: SubtitleTrackKind;
  readonly language?: string;
  readonly label?: string;
  readonly cues: readonly SubtitleCue[];
  readonly defaultStyleId?: SubtitleStyleId;
  readonly extensions: SubtitleExtensionMap;
}

/** Named binary or textual resource associated with a subtitle document. */
export interface SubtitleAttachment {
  readonly id: SubtitleAttachmentId;
  readonly name: string;
  readonly mediaType?: string;
  readonly data?: string;
  readonly extensions: SubtitleExtensionMap;
}

/** Canonical multi-track subtitle document. */
export interface SubtitleDocument {
  readonly id: SubtitleDocumentId;
  readonly metadata: SubtitleDocumentMetadata;
  readonly tracks: readonly SubtitleTrack[];
  readonly styles: readonly SubtitleStyle[];
  readonly regions: readonly SubtitleRegion[];
  readonly attachments: readonly SubtitleAttachment[];
  readonly extensions: SubtitleExtensionMap;
}

/** Creates an immutable subtitle track with normalized defaults. */
export const createSubtitleTrack = (
  input: Omit<SubtitleTrack, "extensions"> & {
    readonly extensions?: SubtitleExtensionMap;
  },
): SubtitleTrack =>
  Object.freeze({
    ...input,
    cues: Object.freeze([...input.cues]),
    extensions: input.extensions ?? emptySubtitleExtensions(),
  });

/** Creates an immutable canonical document with normalized collections. */
export const createSubtitleDocument = (
  input: Pick<SubtitleDocument, "id"> & Partial<Omit<SubtitleDocument, "id">>,
): SubtitleDocument =>
  Object.freeze({
    id: input.id,
    metadata: Object.freeze(input.metadata ?? {}),
    tracks: Object.freeze([...(input.tracks ?? [])]),
    styles: Object.freeze([...(input.styles ?? [])]),
    regions: Object.freeze([...(input.regions ?? [])]),
    attachments: Object.freeze([...(input.attachments ?? [])]),
    extensions: input.extensions ?? emptySubtitleExtensions(),
  });

/** Result of validating all canonical document invariants. */
export interface SubtitleValidationResult {
  readonly valid: boolean;
  readonly diagnostics: readonly SubtitleDiagnostic[];
}

/** Configurable quality rules applied in addition to canonical document invariants. */
export interface SubtitleInspectionOptions {
  readonly detectOverlaps: boolean;
  readonly detectEmptyCues: boolean;
  readonly minimumDurationMs: number;
  readonly maximumCharactersPerSecond: number;
  readonly maximumLines: number;
}

/** Default quality thresholds suitable for general-purpose subtitle editing. */
export const defaultSubtitleInspectionOptions: SubtitleInspectionOptions = Object.freeze({
  detectOverlaps: true,
  detectEmptyCues: true,
  minimumDurationMs: 500,
  maximumCharactersPerSecond: 25,
  maximumLines: 2,
});

const isJsonSerializable = (
  value: unknown,
  ancestors: ReadonlySet<unknown> = new Set(),
): boolean => {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return true;
  }
  if (typeof value === "number") return Number.isFinite(value);
  if (
    typeof value === "undefined" ||
    typeof value === "bigint" ||
    typeof value === "function" ||
    typeof value === "symbol"
  ) {
    return false;
  }
  if (typeof value !== "object" || ancestors.has(value)) return false;
  const nextAncestors = new Set(ancestors).add(value);
  if (Array.isArray(value)) {
    return value.every((entry) => isJsonSerializable(entry, nextAncestors));
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.values(value).every(
    (entry) => typeof entry === "undefined" || isJsonSerializable(entry, nextAncestors),
  );
};

/** Validates canonical invariants and configured quality rules without mutating the document. */
export const validateSubtitleDocument = (
  document: SubtitleDocument,
  inspection: SubtitleInspectionOptions = defaultSubtitleInspectionOptions,
): SubtitleValidationResult => {
  const diagnostics: SubtitleDiagnostic[] = [];
  const seen = new Set<string>();
  const styleIds = new Set(document.styles.map((style) => style.id));
  const regionIds = new Set(document.regions.map((region) => region.id));
  const addId = (id: string, kind: string): void => {
    if (seen.has(id)) {
      diagnostics.push({
        code: "duplicate-id",
        severity: "error",
        message: `Duplicate ${kind} ID "${id}".`,
      });
    }
    seen.add(id);
  };
  addId(document.id, "document");
  for (const style of document.styles) {
    addId(style.id, "style");
    if (style.basedOn && !styleIds.has(style.basedOn)) {
      diagnostics.push({
        code: "unknown-base-style",
        severity: "error",
        message: `Style "${style.id}" references unknown base style "${style.basedOn}".`,
        location: { styleId: style.id },
      });
    }
  }
  for (const style of document.styles) {
    const inheritance = new Set<SubtitleStyleId>([style.id]);
    let parentId = style.basedOn;
    while (parentId) {
      if (inheritance.has(parentId)) {
        diagnostics.push({
          code: "cyclic-style-inheritance",
          severity: "error",
          message: `Style "${style.id}" has cyclic inheritance.`,
          location: { styleId: style.id },
        });
        break;
      }
      inheritance.add(parentId);
      parentId = document.styles.find((candidate) => candidate.id === parentId)?.basedOn;
    }
  }
  for (const region of document.regions) addId(region.id, "region");
  for (const attachment of document.attachments) {
    addId(attachment.id, "attachment");
  }
  for (const track of document.tracks) {
    addId(track.id, "track");
    if (track.defaultStyleId && !styleIds.has(track.defaultStyleId)) {
      diagnostics.push({
        code: "unknown-default-style",
        severity: "error",
        message: `Track "${track.id}" references an unknown default style.`,
        location: { trackId: track.id },
      });
    }
    let previousStart = -Infinity;
    let previousEnd = -Infinity;
    for (const cue of track.cues) {
      addId(cue.id, "cue");
      if (cue.timing.start < 0 || cue.timing.end <= cue.timing.start) {
        diagnostics.push({
          code: "invalid-cue-timing",
          severity: "error",
          message: "Cue end must be after a non-negative start.",
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      if (cue.timing.start < previousStart) {
        diagnostics.push({
          code: "unsorted-cues",
          severity: "warning",
          message: "Track cues are not sorted by start time.",
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      if (inspection.detectOverlaps && cue.timing.start < previousEnd) {
        diagnostics.push({
          code: "overlapping-cue",
          severity: "warning",
          message: "Cue overlaps the previous cue.",
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      previousStart = cue.timing.start;
      previousEnd = Math.max(previousEnd, cue.timing.end);
      const text = cueContentToPlainText(cue.payload.content);
      const durationSeconds = (cue.timing.end - cue.timing.start) / 1_000_000;
      if (inspection.detectEmptyCues && text.trim().length === 0) {
        diagnostics.push({
          code: "empty-cue",
          severity: "info",
          message: "Cue contains no subtitle text.",
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      if (
        inspection.minimumDurationMs > 0 &&
        durationSeconds < inspection.minimumDurationMs / 1_000
      ) {
        diagnostics.push({
          code: "short-cue",
          severity: "warning",
          message: `Cue duration is shorter than ${inspection.minimumDurationMs} ms.`,
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      if (
        durationSeconds > 0 &&
        text.trim().length > 0 &&
        inspection.maximumCharactersPerSecond > 0 &&
        text.trim().length / durationSeconds > inspection.maximumCharactersPerSecond
      ) {
        diagnostics.push({
          code: "high-reading-speed",
          severity: "warning",
          message: `Cue reading speed exceeds ${inspection.maximumCharactersPerSecond} characters per second.`,
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      if (inspection.maximumLines > 0 && text.split(/\r?\n/).length > inspection.maximumLines) {
        diagnostics.push({
          code: "too-many-lines",
          severity: "warning",
          message: `Cue uses more than ${inspection.maximumLines} text lines.`,
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      for (const styleId of cue.styleIds) {
        if (!styleIds.has(styleId)) {
          diagnostics.push({
            code: "unknown-cue-style",
            severity: "error",
            message: `Cue references unknown style "${styleId}".`,
            location: { trackId: track.id, cueId: cue.id },
          });
        }
      }
      if (cue.regionId && !regionIds.has(cue.regionId)) {
        diagnostics.push({
          code: "unknown-cue-region",
          severity: "error",
          message: `Cue references unknown region "${cue.regionId}".`,
          location: { trackId: track.id, cueId: cue.id },
        });
      }
      diagnostics.push(
        ...validateCueContent(cue.payload.content).map((diagnostic) => ({
          ...diagnostic,
          location: { trackId: track.id, cueId: cue.id },
        })),
      );
    }
  }
  if (!isJsonSerializable(document)) {
    diagnostics.push({
      code: "non-serializable-document",
      severity: "error",
      message: "Subtitle document must be JSON serializable.",
    });
  }
  return Object.freeze({
    valid: diagnostics.every((diagnostic) => diagnostic.severity !== "error"),
    diagnostics: Object.freeze(diagnostics),
  });
};
