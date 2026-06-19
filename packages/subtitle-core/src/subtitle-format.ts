import type { SubtitleDocument } from "./subtitle-types";

/** Framework-independent subtitle serialization format. */
export interface SubtitleFormat {
  readonly id: string;
  readonly label: string;
  readonly extensions: readonly string[];
  parse(input: string, options: { readonly id: string; readonly title: string }): SubtitleDocument;
  serialize(document: SubtitleDocument): string;
}
