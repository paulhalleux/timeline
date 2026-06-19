/** SubRip-specific source details retained for same-format export. */
export interface SrtSourceState {
  readonly originalCueNumbers: readonly number[];
  readonly nonStandardTags?: readonly string[];
}

/** Options used while importing a SubRip document. */
export interface SrtImportOptions {
  readonly language?: string;
}

/** Options controlling SubRip serialization and loss handling. */
export interface SrtExportOptions {
  readonly lineEnding?: "lf" | "crlf";
  readonly encoding?: "utf-8";
  readonly renumberCues?: boolean;
  readonly unsupportedStyleBehavior?: "drop" | "flatten" | "error";
}
