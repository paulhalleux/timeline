/** One timed subtitle cue measured in milliseconds. */
export interface SubtitleCue {
  readonly id: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly text: string;
}

/** Immutable subtitle document independent from files and UI frameworks. */
export interface SubtitleDocument {
  readonly id: string;
  readonly title: string;
  readonly language?: string;
  readonly cues: readonly SubtitleCue[];
}

/** Input accepted when creating or replacing a cue. */
export type SubtitleCueInput = Omit<SubtitleCue, "id"> & { readonly id?: string };

/** Validation issue produced for malformed timing or content. */
export interface SubtitleIssue {
  readonly cueId?: string;
  readonly code: "invalid-range" | "overlap" | "empty-text";
  readonly message: string;
}
