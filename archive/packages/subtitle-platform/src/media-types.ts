/** Imported audio or video metadata consumed by subtitle workspaces. */
export interface SubtitleMedia {
  readonly id: string;
  readonly name: string;
  readonly kind: "audio" | "video";
  readonly durationMs: number;
  /** Estimated source video frame rate, when available. */
  readonly frameRate?: number;
  readonly url?: string;
  readonly mimeType?: string;
  readonly waveformPeaks?: Float32Array;
}

/** Byte input accepted by contributed media importers. */
export interface MediaImportInput {
  readonly name: string;
  readonly type: string;
  readonly data: ArrayBuffer;
  readonly url?: string;
}

/** Extensible browser- or host-specific audio/video decoder. */
export interface SubtitleMediaImporter {
  readonly id: string;
  readonly accepts: readonly string[];
  import(input: MediaImportInput): Promise<SubtitleMedia>;
}
