import { describe, expect, test } from "bun:test";
import { cueContentToPlainText, getSubtitleExtension } from "@subtitle/core";

import { webVttCueExtension, webVttFormat } from "./index";

describe("WebVTT format", () => {
  test("parses voices, classes, ruby, regions, and native blocks", async () => {
    const result = await webVttFormat.parse(
      {
        fileName: "sample.vtt",
        bytes: new TextEncoder().encode(
          "WEBVTT\nKind: captions\n\nNOTE retained\n\nSTYLE\n::cue { color: lime }\n\nREGION\nid=bottom\n\nintro\n00:01.000 --> 00:03.000 align:start position:20%\n<v Alice>Hello</v> <c.warning>world</c> <ruby>漢<rt>kan</rt></ruby>",
        ),
      },
      {},
    );
    const cue = result.document.tracks[0]!.cues[0]!;
    expect(cueContentToPlainText(cue.payload.content)).toContain("Hello");
    expect(getSubtitleExtension(cue.extensions, webVttCueExtension)?.classes).toEqual(["warning"]);
    expect(result.document.regions).toHaveLength(1);
    expect(result.source.formatState?.notes).toHaveLength(1);
  });

  test("round trips cue identifiers and source blocks", async () => {
    const imported = await webVttFormat.parse(
      {
        fileName: "sample.vtt",
        bytes: new TextEncoder().encode(
          "WEBVTT\n\nNOTE retained\n\ncue-id\n00:01.000 --> 00:02.000\nHello\n",
        ),
      },
      {},
    );
    const output = await webVttFormat.serialize(
      { document: imported.document, source: imported.source },
      {},
    );
    const text = new TextDecoder().decode(output.bytes);
    expect(text).toContain("NOTE retained");
    expect(text).toContain("cue-id");
  });
});
