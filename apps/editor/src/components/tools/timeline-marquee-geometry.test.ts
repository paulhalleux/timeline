import { describe, expect, test } from "bun:test";

import { intersectsTimelineMarquee } from "./timeline-marquee-geometry";

describe("intersectsTimelineMarquee", () => {
  test("selects only items intersecting both axes", () => {
    const cue = { left: 100, right: 200, top: 50, bottom: 100 };

    expect(intersectsTimelineMarquee(cue, { left: 50, right: 150, top: 75, bottom: 125 })).toBe(
      true,
    );
    expect(intersectsTimelineMarquee(cue, { left: 50, right: 150, top: 101, bottom: 125 })).toBe(
      false,
    );
    expect(intersectsTimelineMarquee(cue, { left: 201, right: 300, top: 75, bottom: 125 })).toBe(
      false,
    );
  });
});
