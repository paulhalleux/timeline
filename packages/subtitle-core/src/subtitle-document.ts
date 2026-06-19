import type {
  SubtitleCue,
  SubtitleCueInput,
  SubtitleDocument,
  SubtitleIssue,
} from "./subtitle-types";

const cueId = (): string =>
  `cue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const normalizeCue = (input: SubtitleCueInput): SubtitleCue =>
  Object.freeze({
    id: input.id ?? cueId(),
    startMs: Math.max(0, Math.round(input.startMs)),
    endMs: Math.max(0, Math.round(input.endMs)),
    text: input.text,
  });

const sortCues = (cues: readonly SubtitleCue[]): readonly SubtitleCue[] =>
  Object.freeze(
    [...cues].sort(
      (left, right) =>
        left.startMs - right.startMs || left.endMs - right.endMs || left.id.localeCompare(right.id),
    ),
  );

/** Creates a normalized immutable subtitle document. */
export const createSubtitleDocument = (options: {
  readonly id: string;
  readonly title: string;
  readonly language?: string;
  readonly cues?: readonly SubtitleCueInput[];
}): SubtitleDocument =>
  Object.freeze({
    id: options.id,
    title: options.title,
    language: options.language,
    cues: sortCues((options.cues ?? []).map(normalizeCue)),
  });

/** Inserts a cue and returns a new sorted document. */
export const insertCue = (document: SubtitleDocument, input: SubtitleCueInput): SubtitleDocument =>
  Object.freeze({
    ...document,
    cues: sortCues([...document.cues, normalizeCue(input)]),
  });

/** Replaces selected cue fields and returns a new sorted document. */
export const updateCue = (
  document: SubtitleDocument,
  cueIdToUpdate: string,
  patch: Partial<Omit<SubtitleCue, "id">>,
): SubtitleDocument =>
  Object.freeze({
    ...document,
    cues: sortCues(
      document.cues.map((cue) =>
        cue.id === cueIdToUpdate ? normalizeCue({ ...cue, ...patch, id: cue.id }) : cue,
      ),
    ),
  });

/** Removes one cue without mutating the source document. */
export const removeCue = (document: SubtitleDocument, cueIdToRemove: string): SubtitleDocument =>
  Object.freeze({
    ...document,
    cues: Object.freeze(document.cues.filter((cue) => cue.id !== cueIdToRemove)),
  });

/** Splits one cue at a time and preserves its text in both resulting cues. */
export const splitCue = (
  document: SubtitleDocument,
  cueIdToSplit: string,
  atMs: number,
): SubtitleDocument => {
  const cue = document.cues.find((candidate) => candidate.id === cueIdToSplit);
  if (!cue || atMs <= cue.startMs || atMs >= cue.endMs) return document;
  const withoutCue = removeCue(document, cue.id);
  return insertCue(
    insertCue(withoutCue, {
      id: cue.id,
      startMs: cue.startMs,
      endMs: atMs,
      text: cue.text,
    }),
    { startMs: atMs, endMs: cue.endMs, text: cue.text },
  );
};

/** Validates cue ranges, text, and chronological overlap. */
export const validateSubtitleDocument = (document: SubtitleDocument): readonly SubtitleIssue[] => {
  const issues: SubtitleIssue[] = [];
  for (const [index, cue] of document.cues.entries()) {
    if (cue.endMs <= cue.startMs) {
      issues.push({
        cueId: cue.id,
        code: "invalid-range",
        message: "Cue end must be after its start.",
      });
    }
    if (cue.text.trim().length === 0) {
      issues.push({
        cueId: cue.id,
        code: "empty-text",
        message: "Cue text must not be empty.",
      });
    }
    const previous = document.cues[index - 1];
    if (previous && cue.startMs < previous.endMs) {
      issues.push({
        cueId: cue.id,
        code: "overlap",
        message: "Cue overlaps the previous cue.",
      });
    }
  }
  return Object.freeze(issues);
};
