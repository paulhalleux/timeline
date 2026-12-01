import { cueContentToPlainText, type CueContentNode } from "./content";
import type {
  SubtitleCue,
  SubtitleDocument,
  SubtitleDocumentMetadata,
  SubtitleTrack,
} from "./document";
import type { SubtitleDiagnostic } from "./diagnostics";
import type { SubtitleExtensionMap } from "./extensions";
import type { SubtitleCueId, SubtitleStyleId, SubtitleTrackId } from "./ids";
import type { CuePresentationSettings } from "./styles";
import type { CueTiming, SubtitleTime } from "./time";
import { shiftTiming } from "./time";
import {
  countSubtitleContentMatches,
  replaceSubtitleTextContent,
  type SubtitleTextSearchOptions,
} from "./search";

/** Explicit source of new cue identifiers for deterministic operations. */
export interface SubtitleIdGenerator {
  cueId(): SubtitleCueId;
}

/** Immutable result returned by a subtitle document operation. */
export interface SubtitleOperationResult {
  readonly document: SubtitleDocument;
  readonly diagnostics: readonly SubtitleDiagnostic[];
  readonly affectedCueIds: readonly SubtitleCueId[];
}

const result = (
  document: SubtitleDocument,
  affectedCueIds: readonly SubtitleCueId[],
  diagnostics: readonly SubtitleDiagnostic[] = [],
): SubtitleOperationResult =>
  Object.freeze({
    document,
    affectedCueIds: Object.freeze([...affectedCueIds]),
    diagnostics: Object.freeze([...diagnostics]),
  });

const replaceTrack = (
  document: SubtitleDocument,
  trackId: SubtitleTrackId,
  update: (track: SubtitleTrack) => SubtitleTrack,
): SubtitleDocument => ({
  ...document,
  tracks: Object.freeze(
    document.tracks.map((track) => (track.id === trackId ? update(track) : track)),
  ),
});

const locateCue = (
  document: SubtitleDocument,
  cueId: SubtitleCueId,
): { readonly track: SubtitleTrack; readonly cue: SubtitleCue } => {
  for (const track of document.tracks) {
    const cue = track.cues.find((candidate) => candidate.id === cueId);
    if (cue) return { track, cue };
  }
  throw new TypeError(`Unknown subtitle cue "${cueId}"`);
};

/** Replaces canonical document metadata. */
export const updateDocumentMetadata = (
  document: SubtitleDocument,
  metadata: SubtitleDocumentMetadata,
): SubtitleOperationResult =>
  result(
    {
      ...document,
      metadata: Object.freeze({ ...metadata }),
    },
    [],
  );

/** Updates editable track-level language, label, and semantic kind. */
export const updateTrackProperties = (
  document: SubtitleDocument,
  trackId: SubtitleTrackId,
  properties: Pick<SubtitleTrack, "kind" | "label" | "language">,
): SubtitleOperationResult =>
  result(
    replaceTrack(document, trackId, (track) => ({
      ...track,
      ...properties,
    })),
    [],
  );

/** Adds a cue to the end of a target track. */
export const addCue = (
  document: SubtitleDocument,
  trackId: SubtitleTrackId,
  cue: SubtitleCue,
): SubtitleOperationResult =>
  result(
    replaceTrack(document, trackId, (track) => ({
      ...track,
      cues: Object.freeze([...track.cues, cue]),
    })),
    [cue.id],
  );

/** Removes cues from every track by identifier. */
export const removeCues = (
  document: SubtitleDocument,
  cueIds: readonly SubtitleCueId[],
): SubtitleOperationResult => {
  const ids = new Set(cueIds);
  return result(
    {
      ...document,
      tracks: Object.freeze(
        document.tracks.map((track) => ({
          ...track,
          cues: Object.freeze(track.cues.filter((cue) => !ids.has(cue.id))),
        })),
      ),
    },
    cueIds,
  );
};

/** Replaces one cue's timing after validating its interval. */
export const updateCueTiming = (
  document: SubtitleDocument,
  cueId: SubtitleCueId,
  timing: CueTiming,
): SubtitleOperationResult => {
  if (timing.start < 0 || timing.end <= timing.start) {
    throw new TypeError("Cue timing must have a non-negative start and positive duration");
  }
  const { track } = locateCue(document, cueId);
  return result(
    replaceTrack(document, track.id, (current) => ({
      ...current,
      cues: Object.freeze(
        current.cues.map((cue) =>
          cue.id === cueId ? { ...cue, timing: Object.freeze(timing) } : cue,
        ),
      ),
    })),
    [cueId],
  );
};

/** Replaces one cue's semantic content. */
export const updateCueContent = (
  document: SubtitleDocument,
  cueId: SubtitleCueId,
  content: readonly CueContentNode[],
): SubtitleOperationResult => {
  const { track } = locateCue(document, cueId);
  return result(
    replaceTrack(document, track.id, (current) => ({
      ...current,
      cues: Object.freeze(
        current.cues.map((cue) =>
          cue.id === cueId
            ? {
                ...cue,
                payload: {
                  type: "rich-text" as const,
                  content: Object.freeze([...content]),
                },
              }
            : cue,
        ),
      ),
    })),
    [cueId],
  );
};

/** Replaces matching cue text across a document as one immutable operation. */
export const replaceSubtitleText = (
  document: SubtitleDocument,
  options: SubtitleTextSearchOptions & {
    readonly replacement: string;
    readonly cueIds?: readonly SubtitleCueId[];
  },
): SubtitleOperationResult => {
  const limitedCueIds = options.cueIds ? new Set(options.cueIds) : undefined;
  const affectedCueIds: SubtitleCueId[] = [];
  const tracks = document.tracks.map((track) => ({
    ...track,
    cues: Object.freeze(
      track.cues.map((cue) => {
        if (limitedCueIds && !limitedCueIds.has(cue.id)) return cue;
        if (countSubtitleContentMatches(cue.payload.content, options) === 0) {
          return cue;
        }
        affectedCueIds.push(cue.id);
        return {
          ...cue,
          payload: {
            type: "rich-text" as const,
            content: replaceSubtitleTextContent(cue.payload.content, options, options.replacement),
          },
        };
      }),
    ),
  }));
  if (affectedCueIds.length === 0) return result(document, []);
  return result({ ...document, tracks: Object.freeze(tracks) }, affectedCueIds);
};

/** Replaces editable cue presentation and format-extension properties. */
export const updateCueProperties = (
  document: SubtitleDocument,
  cueId: SubtitleCueId,
  properties: {
    readonly settings?: CuePresentationSettings;
    readonly styleIds?: readonly SubtitleStyleId[];
    readonly metadata?: Readonly<Record<string, string>>;
    readonly extensions?: SubtitleExtensionMap;
  },
): SubtitleOperationResult => {
  const { track } = locateCue(document, cueId);
  return result(
    replaceTrack(document, track.id, (current) => ({
      ...current,
      cues: Object.freeze(
        current.cues.map((cue) =>
          cue.id === cueId
            ? {
                ...cue,
                settings: properties.settings ?? cue.settings,
                styleIds: properties.styleIds
                  ? Object.freeze([...properties.styleIds])
                  : cue.styleIds,
                metadata: properties.metadata ?? cue.metadata,
                extensions: properties.extensions ?? cue.extensions,
              }
            : cue,
        ),
      ),
    })),
    [cueId],
  );
};

/** Splits a cue at an interior time using an explicit ID generator. */
export const splitCue = (
  document: SubtitleDocument,
  cueId: SubtitleCueId,
  at: SubtitleTime,
  ids: SubtitleIdGenerator,
): SubtitleOperationResult => {
  const { track, cue } = locateCue(document, cueId);
  if (at <= cue.timing.start || at >= cue.timing.end) {
    throw new TypeError("Split time must be inside the cue");
  }
  const secondId = ids.cueId();
  const nextCues = track.cues.flatMap((candidate) =>
    candidate.id === cueId
      ? [
          { ...candidate, timing: { start: candidate.timing.start, end: at } },
          {
            ...candidate,
            id: secondId,
            timing: { start: at, end: candidate.timing.end },
          },
        ]
      : [candidate],
  );
  return result(
    replaceTrack(document, track.id, (current) => ({
      ...current,
      cues: Object.freeze(nextCues),
    })),
    [cueId, secondId],
  );
};

/** Merges cues from one track into the earliest cue. */
export const mergeCues = (
  document: SubtitleDocument,
  cueIds: readonly SubtitleCueId[],
): SubtitleOperationResult => {
  if (cueIds.length < 2) throw new TypeError("At least two cues are required");
  const located = cueIds.map((cueId) => locateCue(document, cueId));
  const track = located[0]!.track;
  if (located.some((entry) => entry.track.id !== track.id)) {
    throw new TypeError("Merged cues must belong to the same track");
  }
  const sorted = located
    .map((entry) => entry.cue)
    .sort((left, right) => left.timing.start - right.timing.start);
  const first = sorted[0]!;
  const merged: SubtitleCue = {
    ...first,
    timing: {
      start: first.timing.start,
      end: sorted[sorted.length - 1]!.timing.end,
    },
    payload: {
      type: "rich-text" as const,
      content: Object.freeze([
        {
          type: "text" as const,
          value: sorted.map((cue) => cueContentToPlainText(cue.payload.content)).join(" "),
        },
      ]),
    },
  };
  const remove = new Set(cueIds);
  return result(
    replaceTrack(document, track.id, (current) => ({
      ...current,
      cues: Object.freeze(current.cues.filter((cue) => !remove.has(cue.id)).concat(merged)),
    })),
    cueIds,
  );
};

/** Shifts selected cues by a canonical time delta. */
export const shiftCues = (
  document: SubtitleDocument,
  cueIds: readonly SubtitleCueId[],
  delta: SubtitleTime,
): SubtitleOperationResult => {
  const ids = new Set(cueIds);
  return result(
    {
      ...document,
      tracks: Object.freeze(
        document.tracks.map((track) => ({
          ...track,
          cues: Object.freeze(
            track.cues.map((cue) =>
              ids.has(cue.id) ? { ...cue, timing: shiftTiming(cue.timing, delta) } : cue,
            ),
          ),
        })),
      ),
    },
    cueIds,
  );
};

/** Sorts one track by cue start time. */
export const sortTrackCues = (
  document: SubtitleDocument,
  trackId: SubtitleTrackId,
): SubtitleOperationResult =>
  result(
    replaceTrack(document, trackId, (track) => ({
      ...track,
      cues: Object.freeze(
        [...track.cues].sort((left, right) => left.timing.start - right.timing.start),
      ),
    })),
    [],
  );

/** Applies a named style to selected cues without duplicating references. */
export const applyCueStyle = (
  document: SubtitleDocument,
  cueIds: readonly SubtitleCueId[],
  styleId: SubtitleStyleId,
): SubtitleOperationResult => {
  const ids = new Set(cueIds);
  return result(
    {
      ...document,
      tracks: Object.freeze(
        document.tracks.map((track) => ({
          ...track,
          cues: Object.freeze(
            track.cues.map((cue) =>
              ids.has(cue.id)
                ? {
                    ...cue,
                    styleIds: Object.freeze([...new Set([...cue.styleIds, styleId])]),
                  }
                : cue,
            ),
          ),
        })),
      ),
    },
    cueIds,
  );
};

/** Moves selected cues to an index in a target track. */
export const moveCues = (
  document: SubtitleDocument,
  cueIds: readonly SubtitleCueId[],
  targetTrackId: SubtitleTrackId,
  index: number,
): SubtitleOperationResult => {
  const ids = new Set(cueIds);
  const moving = document.tracks.flatMap((track) => track.cues.filter((cue) => ids.has(cue.id)));
  if (moving.length !== ids.size) throw new TypeError("Unknown cue in move operation");
  return result(
    {
      ...document,
      tracks: Object.freeze(
        document.tracks.map((track) => {
          const cues = track.cues.filter((cue) => !ids.has(cue.id));
          if (track.id !== targetTrackId) return { ...track, cues: Object.freeze(cues) };
          const insertion = Math.max(0, Math.min(index, cues.length));
          return {
            ...track,
            cues: Object.freeze([...cues.slice(0, insertion), ...moving, ...cues.slice(insertion)]),
          };
        }),
      ),
    },
    cueIds,
  );
};
