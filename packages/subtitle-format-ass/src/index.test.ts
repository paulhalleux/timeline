import { describe, expect, test } from "bun:test";
import { cueContentToPlainText, getSubtitleExtension } from "@subtitle/core";

import { assCueExtension, assFormat } from "./index";

const fixture = `[Script Info]
Title: Example
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, Bold, Italic, Underline
Style: Default,Arial,48,&H00FFFFFF,-1,0,0

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 2,0:00:01.00,0:00:03.50,Default,Alice,10,20,30,fx,{\\i1\\c&H0000FF&}Hello\\Nworld
`;

describe("ASS format", () => {
  test("maps common semantics and preserves native event AST", async () => {
    const result = await assFormat.parse(
      { fileName: "sample.ass", bytes: new TextEncoder().encode(fixture) },
      {},
    );
    const cue = result.document.tracks[0]!.cues[0]!;
    const native = getSubtitleExtension(cue.extensions, assCueExtension);
    expect(cueContentToPlainText(cue.payload.content)).toBe("Hello\nworld");
    expect(native).toMatchObject({ layer: 2, actor: "Alice", effect: "fx" });
    expect(native?.overrideAst.map((node) => node.name)).toContain("i");
  });

  test("retains native overrides on an unchanged round trip", async () => {
    const imported = await assFormat.parse(
      { fileName: "sample.ass", bytes: new TextEncoder().encode(fixture) },
      {},
    );
    const output = await assFormat.serialize(
      { document: imported.document, source: imported.source },
      {},
    );
    expect(new TextDecoder().decode(output.bytes)).toContain("{\\i1\\c&H0000FF&}");
  });
});
