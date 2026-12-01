import { cueContentToPlainText, mapCueContent, type CueContentNode } from "./content";
import type { SubtitleDocument } from "./document";
import type { SubtitleCueId, SubtitleTrackId } from "./ids";

/** Text matching behavior shared by subtitle search and replacement operations. */
export interface SubtitleTextSearchOptions {
  readonly query: string;
  readonly caseSensitive?: boolean;
  readonly wholeWord?: boolean;
}

/** One cue containing at least one text search match. */
export interface SubtitleTextSearchResult {
  readonly cueId: SubtitleCueId;
  readonly trackId: SubtitleTrackId;
  readonly text: string;
  readonly matchCount: number;
}

const escapeRegularExpression = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createSearchExpression = (options: SubtitleTextSearchOptions): RegExp | undefined => {
  if (options.query.length === 0) return undefined;
  const source = escapeRegularExpression(options.query);
  return new RegExp(
    options.wholeWord ? `\\b${source}\\b` : source,
    options.caseSensitive ? "g" : "gi",
  );
};

/** Counts non-overlapping matches using the configured text-search behavior. */
export const countSubtitleTextMatches = (
  text: string,
  options: SubtitleTextSearchOptions,
): number => {
  const expression = createSearchExpression(options);
  return expression ? [...text.matchAll(expression)].length : 0;
};

/** Counts matches that can be replaced without flattening rich cue structure. */
export const countSubtitleContentMatches = (
  content: readonly CueContentNode[],
  options: SubtitleTextSearchOptions,
): number =>
  content.reduce((count, node) => {
    if (node.type === "text") return count + countSubtitleTextMatches(node.value, options);
    if (node.type === "line-break") return count;
    if (node.type === "ruby") return count + countSubtitleContentMatches(node.base, options);
    return count + countSubtitleContentMatches(node.children, options);
  }, 0);

/** Finds matching cues across every track in document order. */
export const findSubtitleText = (
  document: SubtitleDocument,
  options: SubtitleTextSearchOptions,
): readonly SubtitleTextSearchResult[] =>
  Object.freeze(
    document.tracks.flatMap((track) =>
      track.cues.flatMap((cue) => {
        const text = cueContentToPlainText(cue.payload.content);
        const matchCount = countSubtitleContentMatches(cue.payload.content, options);
        return matchCount > 0
          ? [
              Object.freeze({
                cueId: cue.id,
                trackId: track.id,
                text,
                matchCount,
              }),
            ]
          : [];
      }),
    ),
  );

/** Replaces matching text leaves while retaining canonical rich-text structure. */
export const replaceSubtitleTextContent = (
  content: readonly CueContentNode[],
  options: SubtitleTextSearchOptions,
  replacement: string,
): readonly CueContentNode[] => {
  const expression = createSearchExpression(options);
  if (!expression) return content;
  return mapCueContent(content, (node) =>
    node.type === "text"
      ? Object.freeze({
          ...node,
          value: node.value.replace(expression, () => replacement),
        })
      : node,
  );
};
