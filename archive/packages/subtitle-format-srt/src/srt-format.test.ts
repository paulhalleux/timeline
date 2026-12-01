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

import { srtFormat } from "./srt-format";

const input = (text: string, fileName = "example.SRT") => ({
  bytes: new TextEncoder().encode(text),
  fileName,
});

describe("SubRip format", () => {
  test("detects upper-case extensions and parses multiline styled cues", async () => {
    const result = await srtFormat.parse(
      input("\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\n<b>Hello</b>\r\nworld\r\n"),
      {},
    );
    expect(result.document.tracks[0]?.cues).toHaveLength(1);
    expect(result.document.tracks[0]?.cues[0]?.payload.content[0]?.type).toBe("span");
    expect(result.source.lineEnding).toBe("crlf");
    expect(result.source.formatState?.originalCueNumbers).toEqual([1]);
  });

  test("recovers after malformed blocks", async () => {
    const result = await srtFormat.parse(
      input("bad block\n\n2\n00:00:02,000 --> 00:00:04,000\nRecovered\n"),
      {},
    );
    expect(result.document.tracks[0]?.cues).toHaveLength(1);
    expect(result.diagnostics[0]?.code).toBe("srt-malformed-cue");
  });

  test("round trips canonical edits and reports losses", async () => {
    const document = createSubtitleDocument({
      id: subtitleDocumentId("document"),
      tracks: [
        createSubtitleTrack({
          id: subtitleTrackId("track"),
          kind: "subtitles",
          cues: [
            {
              id: subtitleCueId("cue"),
              timing: { start: seconds(1), end: seconds(2) },
              payload: {
                type: "rich-text",
                content: [
                  { type: "voice", name: "Alice", children: [{ type: "text", value: "Hi" }] },
                ],
              },
              settings: {},
              styleIds: [],
              metadata: {},
              extensions: emptySubtitleExtensions(),
            },
          ],
        }),
      ],
    });
    const serialized = await srtFormat.serialize({ document }, {});
    expect(new TextDecoder().decode(serialized.bytes)).toContain("Hi");
    expect(serialized.losses.map((loss) => loss.feature)).toContain("voices");
  });
});
