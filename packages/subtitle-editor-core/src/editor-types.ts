import type { SubtitleDocument } from "@subtitle/core";
import type { SubtitleFormat } from "@subtitle/format-api";

/** Imported audio or video metadata consumed by the editor. */
export interface SubtitleMedia {
  readonly id: string;
  readonly name: string;
  readonly kind: "audio" | "video";
  readonly durationMs: number;
  readonly url?: string;
  readonly waveformPeaks?: Float32Array;
}

/** Input accepted by contributed media importers. */
export interface MediaImportInput {
  readonly name: string;
  readonly type: string;
  readonly data: ArrayBuffer;
  readonly url?: string;
}

/** Extensible decoder for audio and video sources. */
export interface SubtitleMediaImporter {
  readonly id: string;
  readonly accepts: readonly string[];
  import(input: MediaImportInput): Promise<SubtitleMedia>;
}

/** Reactive state owned by one subtitle editor platform instance. */
export interface SubtitleEditorState {
  readonly document?: SubtitleDocument;
  readonly media?: SubtitleMedia;
  readonly selectedCueId?: string;
  readonly playheadMs: number;
  readonly playing: boolean;
}

/** Serialized subtitle input routed through format extensions. */
export interface SubtitleImportInput {
  readonly name: string;
  readonly content: string;
  readonly formatId?: string;
}

/** Public runtime capability exposed by the subtitle editor plugin. */
export interface SubtitleEditorRuntime {
  readonly state: import("@ptl/store").ReadonlyStore<SubtitleEditorState>;
  readonly formats: import("@ptl/platform-core").ExtensionPoint<SubtitleFormat>;
  readonly mediaImporters: import("@ptl/platform-core").ExtensionPoint<SubtitleMediaImporter>;
}
