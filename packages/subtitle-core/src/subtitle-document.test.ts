import { describe, expect, test } from "bun:test";

import {
  createSubtitleDocument,
  insertCue,
  splitCue,
  srtFormat,
  updateCue,
  validateSubtitleDocument,
} from "./index";

describe("subtitle document", () => {
  test("edits cues immutably and keeps chronological order", () => {
    const original = createSubtitleDocument({
      id: "document",
      title: "Example",
      cues: [{ id: "b", startMs: 2_000, endMs: 3_000, text: "Second" }],
    });
    const inserted = insertCue(original, {
      id: "a",
      startMs: 0,
      endMs: 1_000,
      text: "First",
    });
    const updated = updateCue(inserted, "a", { text: "Updated" });
    const split = splitCue(updated, "b", 2_500);

    expect(original.cues).toHaveLength(1);
    expect(updated.cues.map((cue) => cue.id)).toEqual(["a", "b"]);
    expect(split.cues).toHaveLength(3);
    expect(validateSubtitleDocument(split)).toEqual([]);
  });

  test("round-trips SubRip content", () => {
    const parsed = srtFormat.parse("1\n00:00:01,000 --> 00:00:02,500\nHello world\n", {
      id: "sample",
      title: "Sample",
    });
    expect(parsed.cues[0]).toMatchObject({
      startMs: 1_000,
      endMs: 2_500,
      text: "Hello world",
    });
    expect(srtFormat.serialize(parsed)).toContain("00:00:01,000 --> 00:00:02,500");
  });

  test("accepts BOM, lone carriage returns, short milliseconds, and cue settings", () => {
    const parsed = srtFormat.parse(
      "\uFEFF1\r00:00:01,5 --> 00:00:02.25 align:start position:10%\rHello\r\r",
      { id: "variant", title: "Variant" },
    );
    expect(parsed.cues[0]).toMatchObject({
      startMs: 1_500,
      endMs: 2_250,
      text: "Hello",
    });
  });
});
