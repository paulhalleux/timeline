import { describe, expect, test } from "bun:test";

import { detectSubtitleLineEnding, subtitleFileExtension } from "./index";

describe("subtitle format API helpers", () => {
  test("normalizes file extensions", () => {
    expect(subtitleFileExtension("Example.SRT")).toBe("srt");
    expect(subtitleFileExtension("README")).toBeUndefined();
  });

  test("detects source line endings", () => {
    expect(detectSubtitleLineEnding("one\r\ntwo")).toBe("crlf");
    expect(detectSubtitleLineEnding("one\ntwo")).toBe("lf");
  });
});
