import { describe, expect, test } from "bun:test";

import {
  cueContentToPlainText,
  createSubtitleDocument,
  createSubtitleExtension,
  createSubtitleTrack,
  duration,
  frames,
  findSubtitleText,
  getSubtitleExtension,
  milliseconds,
  seconds,
  setSubtitleExtension,
  subtitleCueId,
  subtitleDocumentId,
  subtitleStyleId,
  subtitleTrackId,
  updateCueProperties,
  updateCueTiming,
  updateDocumentMetadata,
  updateTrackProperties,
  validateSubtitleDocument,
  replaceSubtitleText,
} from "./index";

describe("subtitle core", () => {
  const cue = {
    id: subtitleCueId("cue-1"),
    timing: { start: seconds(1), end: seconds(3) },
    payload: {
      type: "rich-text" as const,
      content: [{ type: "text" as const, value: "Hello" }],
    },
    settings: {},
    styleIds: [],
    metadata: {},
    extensions: [],
  };

  test("creates and validates canonical multi-track documents", () => {
    const document = createSubtitleDocument({
      id: subtitleDocumentId("movie-en"),
      metadata: { title: "Example" },
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("main"),
          kind: "subtitles",
          cues: [cue],
        }),
        createSubtitleTrack({
          id: subtitleTrackId("captions"),
          kind: "captions",
          cues: [],
        }),
      ],
    });
    expect(validateSubtitleDocument(document)).toMatchObject({ valid: true });
    expect(cueContentToPlainText(cue.payload.content)).toBe("Hello");
  });

  test("uses microseconds and rational frame rates", () => {
    expect(Number(milliseconds(1))).toBe(1_000);
    expect(Number(duration({ start: seconds(1), end: seconds(3) }))).toBe(2_000_000);
    expect(Number(frames(24, { numerator: 24_000, denominator: 1_001 }))).toBe(1_001_000);
  });

  test("preserves typed extension values", () => {
    const token = createSubtitleExtension<{ readonly layer: number }>("ass.cue");
    const map = setSubtitleExtension([], token, { layer: 3 });
    expect(getSubtitleExtension(map, token)?.layer).toBe(3);
  });

  test("updates timing immutably", () => {
    const document = createSubtitleDocument({
      id: subtitleDocumentId("document"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("main"),
          kind: "subtitles",
          cues: [cue],
        }),
      ],
      styles: [
        {
          id: subtitleStyleId("default"),
          declarations: {},
          extensions: [],
        },
      ],
    });
    const updated = updateCueTiming(document, cue.id, {
      start: seconds(2),
      end: seconds(4),
    });
    expect(document.tracks[0]?.cues[0]?.timing.start).toBe(seconds(1));
    expect(updated.document.tracks[0]?.cues[0]?.timing.start).toBe(seconds(2));
  });

  test("updates format-specific cue properties immutably", () => {
    const token = createSubtitleExtension<{ readonly actor: string }>("ass.cue");
    const document = createSubtitleDocument({
      id: subtitleDocumentId("document"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("main"),
          kind: "subtitles",
          cues: [cue],
        }),
      ],
    });
    const updated = updateCueProperties(document, cue.id, {
      extensions: setSubtitleExtension(cue.extensions, token, {
        actor: "Narrator",
      }),
    });

    expect(getSubtitleExtension(cue.extensions, token)).toBeUndefined();
    expect(
      getSubtitleExtension(updated.document.tracks[0]!.cues[0]!.extensions, token)?.actor,
    ).toBe("Narrator");
  });

  test("updates document metadata and track properties immutably", () => {
    const document = createSubtitleDocument({
      id: subtitleDocumentId("document"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("track"),
          kind: "subtitles",
          label: "Original",
          cues: [],
        }),
      ],
    });
    const metadataResult = updateDocumentMetadata(document, {
      title: "Edited",
      language: "fr",
    });
    const trackResult = updateTrackProperties(metadataResult.document, subtitleTrackId("track"), {
      kind: "captions",
      label: "French captions",
      language: "fr",
    });

    expect(trackResult.document.metadata.title).toBe("Edited");
    expect(trackResult.document.tracks[0]).toMatchObject({
      kind: "captions",
      label: "French captions",
      language: "fr",
    });
    expect(document.metadata.title).toBeUndefined();
    expect(document.tracks[0]?.label).toBe("Original");
  });

  test("reports actionable cue quality diagnostics without rejecting optional fields", () => {
    const document = createSubtitleDocument({
      id: subtitleDocumentId("quality-check"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("main"),
          kind: "subtitles",
          language: undefined,
          cues: [
            {
              ...cue,
              timing: { start: seconds(0), end: milliseconds(400) },
              payload: {
                type: "rich-text",
                content: [{ type: "text", value: "" }],
              },
            },
          ],
        }),
      ],
    });
    const validation = validateSubtitleDocument(document);

    expect(validation.valid).toBe(true);
    expect(validation.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "empty-cue",
      "short-cue",
    ]);
    expect(
      validateSubtitleDocument(document, {
        detectOverlaps: false,
        detectEmptyCues: false,
        minimumDurationMs: 0,
        maximumCharactersPerSecond: 0,
        maximumLines: 0,
      }).diagnostics,
    ).toEqual([]);
  });

  test("finds and replaces subtitle text without flattening rich content", () => {
    const richCue = {
      ...cue,
      payload: {
        type: "rich-text" as const,
        content: [
          { type: "text" as const, value: "Hello " },
          {
            type: "span" as const,
            style: {},
            styleIds: [],
            children: [{ type: "text" as const, value: "world" }],
          },
        ],
      },
    };
    const document = createSubtitleDocument({
      id: subtitleDocumentId("search"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("main"),
          kind: "subtitles",
          cues: [richCue],
        }),
      ],
    });

    expect(findSubtitleText(document, { query: "WORLD" })[0]).toMatchObject({
      cueId: cue.id,
      matchCount: 1,
    });
    const replaced = replaceSubtitleText(document, {
      query: "world",
      replacement: "there",
    });
    const content = replaced.document.tracks[0]!.cues[0]!.payload.content;
    expect(content[1]).toMatchObject({
      type: "span",
      children: [{ type: "text", value: "there" }],
    });
    expect(cueContentToPlainText(content)).toBe("Hello there");
  });
});
