import type {
  SubtitleCueId,
  SubtitleDocumentId,
  SubtitleRegionId,
  SubtitleStyleId,
  SubtitleTrackId,
} from "./ids";

/** Canonical location information associated with a diagnostic. */
export interface SubtitleDiagnosticLocation {
  readonly documentId?: SubtitleDocumentId;
  readonly trackId?: SubtitleTrackId;
  readonly cueId?: SubtitleCueId;
  readonly styleId?: SubtitleStyleId;
  readonly regionId?: SubtitleRegionId;
  readonly sourceLine?: number;
  readonly sourceColumn?: number;
}

/** Structured warning, error, or informational message. */
export interface SubtitleDiagnostic {
  readonly code: string;
  readonly severity: "info" | "warning" | "error";
  readonly message: string;
  readonly location?: SubtitleDiagnosticLocation;
  readonly details?: unknown;
}

/** Explicit description of semantic loss during conversion or export. */
export interface SubtitleFeatureLoss {
  readonly feature: string;
  readonly behavior: "removed" | "flattened" | "approximated";
  readonly cueIds?: readonly SubtitleCueId[];
  readonly message: string;
}
