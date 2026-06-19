import { describe, expect, test } from "bun:test";

import { SubtitleDomScene } from "./subtitle-dom-scene";

describe("SubtitleDomScene", () => {
  test("creates typed React output without raw HTML injection", () => {
    const element = SubtitleDomScene({
      scene: {
        viewport: { width: 1920, height: 1080, pixelRatio: 1 },
        diagnostics: [],
        nodes: [],
      },
    });
    expect(element.type).toBe("div");
    expect(element.props.dangerouslySetInnerHTML).toBeUndefined();
  });
});
