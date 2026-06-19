import { describe, expect, test } from "bun:test";
import {
  createSubtitleDocument,
  createSubtitleTrack,
  emptySubtitleExtensions,
  seconds,
  subtitleCueId,
  subtitleDocumentId,
  subtitleTrackId,
} from "@subtitle/core";

import { createSubtitleRenderer, createSubtitleRenderIndex } from "./index";

const document = createSubtitleDocument({
  id: subtitleDocumentId("document"),
  tracks: [
    createSubtitleTrack({
      id: subtitleTrackId("track"),
      kind: "subtitles",
      cues: [
        {
          id: subtitleCueId("first"),
          timing: { start: seconds(1), end: seconds(3) },
          payload: {
            type: "rich-text",
            content: [
              {
                type: "span",
                style: { italic: true },
                styleIds: [],
                children: [{ type: "text", value: "Hello" }],
              },
              { type: "line-break" },
              {
                type: "ruby",
                base: [{ type: "text", value: "漢" }],
                annotation: [{ type: "text", value: "kan" }],
              },
            ],
          },
          settings: { direction: "rtl", verticalAlign: "bottom" },
          styleIds: [],
          metadata: {},
          extensions: emptySubtitleExtensions(),
        },
      ],
    }),
  ],
});

describe("subtitle render core", () => {
  test("queries active cues with half-open timing semantics", () => {
    const index = createSubtitleRenderIndex(document);
    expect(index.query(seconds(1))).toHaveLength(1);
    expect(index.query(seconds(3))).toHaveLength(0);
  });

  test("plans deterministic renderer-neutral rich-text scenes", () => {
    const scene = createSubtitleRenderer().createScene({
      document,
      time: seconds(2),
      viewport: { width: 1920, height: 1080, pixelRatio: 1 },
      settings: { fontScale: 1 },
    });
    expect(scene.nodes).toHaveLength(1);
    expect(scene.nodes[0]).toMatchObject({
      type: "text-block",
      direction: "rtl",
      lines: [
        { runs: [{ text: "Hello", style: { italic: true } }] },
        { runs: [{ text: "漢", ruby: { annotation: "kan" } }] },
      ],
    });
  });
});
