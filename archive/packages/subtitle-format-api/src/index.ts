import type { SubtitleDiagnostic, SubtitleDocument, SubtitleFeatureLoss } from "@subtitle/core";

/** Byte-oriented input accepted by every subtitle format implementation. */
export interface SubtitleInput {
  readonly bytes: Uint8Array;
  readonly fileName?: string;
  readonly mimeType?: string;
}

/** Confidence result returned by format detection. */
export interface SubtitleDetectionResult {
  readonly detected: boolean;
  readonly confidence: number;
  readonly diagnostics: readonly SubtitleDiagnostic[];
}

/** Features natively represented by a subtitle format. */
export interface SubtitleFormatCapabilities {
  readonly multipleTracks: boolean;
  readonly cueIdentifiers: boolean;
  readonly inlineStyles: boolean;
  readonly positioning: boolean;
  readonly regions: boolean;
  readonly namedStyles: boolean;
  readonly ruby: boolean;
  readonly voices: boolean;
  readonly timedContent: boolean;
  readonly images: boolean;
  readonly nativeExtensionIds: readonly string[];
}

/** Source details retained to improve same-format exports. */
export interface SubtitleSourceInfo<TFormatState = unknown> {
  readonly formatId: string;
  readonly fileName?: string;
  readonly encoding?: string;
  readonly lineEnding?: "lf" | "crlf";
  readonly formatState?: TFormatState;
}

/** Successful or recovered parse output. */
export interface SubtitleImportResult<TFormatState = unknown> {
  readonly document: SubtitleDocument;
  readonly source: SubtitleSourceInfo<TFormatState>;
  readonly diagnostics: readonly SubtitleDiagnostic[];
}

/** Explicit compatibility result produced before serialization. */
export interface SubtitleExportAnalysis {
  readonly supported: boolean;
  readonly diagnostics: readonly SubtitleDiagnostic[];
  readonly losses: readonly SubtitleFeatureLoss[];
}

/** Canonical document and optional source state passed to an exporter. */
export interface SubtitleExportInput<TFormatState = unknown> {
  readonly document: SubtitleDocument;
  readonly source?: SubtitleSourceInfo<TFormatState>;
}

/** Serialized subtitle bytes and all export diagnostics. */
export interface SubtitleExportResult {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly fileExtension: string;
  readonly diagnostics: readonly SubtitleDiagnostic[];
  readonly losses: readonly SubtitleFeatureLoss[];
}

/** Stable contract implemented by independent subtitle format packages. */
export interface SubtitleFormat<
  TImportOptions = void,
  TExportOptions = void,
  TFormatState = unknown,
> {
  readonly id: string;
  readonly name: string;
  readonly extensions: readonly string[];
  readonly mimeTypes: readonly string[];
  readonly capabilities: SubtitleFormatCapabilities;
  detect(input: SubtitleInput): Promise<SubtitleDetectionResult>;
  parse(input: SubtitleInput, options: TImportOptions): Promise<SubtitleImportResult<TFormatState>>;
  analyzeExport(document: SubtitleDocument, options: TExportOptions): SubtitleExportAnalysis;
  serialize(
    input: SubtitleExportInput<TFormatState>,
    options: TExportOptions,
  ): Promise<SubtitleExportResult>;
}

/** Returns a normalized lower-case extension without a leading dot. */
export const subtitleFileExtension = (fileName: string | undefined): string | undefined => {
  const match = fileName?.match(/\.([^.\\/]+)$/);
  return match?.[1]?.toLowerCase();
};

/** Detects the dominant line ending in decoded subtitle text. */
export const detectSubtitleLineEnding = (text: string): "lf" | "crlf" =>
  text.includes("\r\n") ? "crlf" : "lf";
