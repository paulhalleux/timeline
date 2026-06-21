import type { ReadonlyStore } from "@ptl/store";
import type {
  CueContentNode,
  CueTiming,
  SubtitleCue,
  SubtitleCueId,
  SubtitleDiagnostic,
  SubtitleDocument,
  SubtitleDocumentMetadata,
  SubtitleIdGenerator,
  SubtitleInspectionOptions,
  SubtitleStyleId,
  SubtitleTime,
  SubtitleTrack,
  SubtitleTrackId,
  SubtitleTextSearchOptions,
} from "@subtitle/core";
import type {
  SubtitleDetectionResult,
  SubtitleExportAnalysis,
  SubtitleExportResult,
  SubtitleFormat,
  SubtitleImportResult,
  SubtitleInput,
  SubtitleSourceInfo,
} from "@subtitle/format-api";

/** Erased format type stored by generic editor collections. */
export type AnySubtitleFormat = SubtitleFormat<any, any, any>;

/** Observable format collection consumed without platform dependencies. */
export type SubtitleFormatStore = ReadonlyStore<readonly AnySubtitleFormat[]>;

/** Persisted document state managed by an editor session. */
export interface SubtitleEditorDocumentState {
  readonly document?: SubtitleDocument;
  readonly source?: SubtitleSourceInfo<unknown>;
  readonly diagnostics: readonly SubtitleDiagnostic[];
  readonly dirty: boolean;
  readonly revision: number;
}

/** Transient interaction state kept separate from document history. */
export interface SubtitleEditorUiState {
  readonly selectedCueIds: readonly SubtitleCueId[];
  readonly focusedCueId?: SubtitleCueId;
  readonly playhead: SubtitleTime;
  readonly activeTrackId?: SubtitleTrackId;
  readonly playing: boolean;
}

/** Undo and redo availability for the current session. */
export interface SubtitleEditorHistoryState {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** Supported immutable document commands. */
export type SubtitleEditorCommand =
  | {
      readonly type: "add-cue";
      readonly trackId: SubtitleTrackId;
      readonly cue: SubtitleCue;
    }
  | { readonly type: "delete-cues"; readonly cueIds: readonly SubtitleCueId[] }
  | {
      readonly type: "update-cue-timing";
      readonly cueId: SubtitleCueId;
      readonly timing: CueTiming;
    }
  | {
      readonly type: "update-cue-content";
      readonly cueId: SubtitleCueId;
      readonly content: readonly CueContentNode[];
    }
  | {
      readonly type: "update-cue-properties";
      readonly cueId: SubtitleCueId;
      readonly properties: Pick<SubtitleCue, "settings" | "styleIds" | "metadata" | "extensions">;
    }
  | {
      readonly type: "update-document-metadata";
      readonly metadata: SubtitleDocumentMetadata;
    }
  | {
      readonly type: "update-track-properties";
      readonly trackId: SubtitleTrackId;
      readonly properties: Pick<SubtitleTrack, "kind" | "label" | "language">;
    }
  | {
      readonly type: "replace-text";
      readonly options: SubtitleTextSearchOptions & {
        readonly replacement: string;
        readonly cueIds?: readonly SubtitleCueId[];
      };
    }
  | {
      readonly type: "split-cue";
      readonly cueId: SubtitleCueId;
      readonly at: SubtitleTime;
    }
  | { readonly type: "merge-cues"; readonly cueIds: readonly SubtitleCueId[] }
  | {
      readonly type: "move-cues";
      readonly cueIds: readonly SubtitleCueId[];
      readonly trackId: SubtitleTrackId;
      readonly index: number;
    }
  | {
      readonly type: "apply-style";
      readonly cueIds: readonly SubtitleCueId[];
      readonly styleId: SubtitleStyleId;
    }
  | {
      readonly type: "shift-cues";
      readonly cueIds: readonly SubtitleCueId[];
      readonly delta: SubtitleTime;
    }
  | { readonly type: "sort-track"; readonly trackId: SubtitleTrackId };

/** Ranked detection candidate returned by the editor. */
export interface SubtitleFormatDetectionCandidate {
  readonly format: AnySubtitleFormat;
  readonly result: SubtitleDetectionResult;
}

/** Detection summary sorted from highest to lowest confidence. */
export interface FormatDetectionSummary {
  readonly candidates: readonly SubtitleFormatDetectionCandidate[];
  readonly best?: SubtitleFormatDetectionCandidate;
}

/** Input used to open subtitle bytes in a session. */
export interface OpenSubtitleInput extends SubtitleInput {
  readonly formatId?: string;
  readonly options?: unknown;
}

/** Input used to analyze an export without serializing bytes. */
export interface AnalyzeSubtitleExportInput {
  readonly format: AnySubtitleFormat;
  readonly options?: unknown;
}

/** Input used to serialize the current canonical document. */
export interface ExportSubtitleInput extends AnalyzeSubtitleExportInput {
  readonly acknowledgeLosses?: boolean;
}

/** Construction options for an isolated subtitle editor service. */
export interface SubtitleEditorOptions {
  readonly formats: SubtitleFormatStore;
  readonly ids: SubtitleIdGenerator;
}

/** Platform-independent subtitle editor session API. */
export interface SubtitleEditorService {
  readonly documentState: ReadonlyStore<SubtitleEditorDocumentState>;
  readonly uiState: ReadonlyStore<SubtitleEditorUiState>;
  readonly historyState: ReadonlyStore<SubtitleEditorHistoryState>;
  readonly formats: SubtitleFormatStore;
  detectFormat(input: SubtitleInput): Promise<FormatDetectionSummary>;
  open(input: OpenSubtitleInput): Promise<SubtitleImportResult<unknown>>;
  close(): void;
  execute(command: SubtitleEditorCommand, groupId?: string): void;
  undo(): void;
  redo(): void;
  markSaved(source?: SubtitleSourceInfo<unknown>): void;
  analyzeExport(input: AnalyzeSubtitleExportInput): SubtitleExportAnalysis;
  export(input: ExportSubtitleInput): Promise<SubtitleExportResult>;
  setSelection(cueIds: readonly SubtitleCueId[], focusedCueId?: SubtitleCueId): void;
  setPlayhead(playhead: SubtitleTime): void;
  setActiveTrack(trackId?: SubtitleTrackId): void;
  setPlaying(playing: boolean): void;
  /** Re-runs document diagnostics with a new quality-inspection policy. */
  setInspectionOptions(options: SubtitleInspectionOptions): void;
  dispose(): void;
}
