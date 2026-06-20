import { describe, expect, test } from "bun:test";

import { intersectsTimelineMarquee } from "./timeline-marquee-geometry";

describe("intersectsTimelineMarquee", () => {
  test("selects intersecting items in either drag direction", () => {
    const cue = { left: 100, right: 200 };

    expect(intersectsTimelineMarquee(cue, 50, 150)).toBe(true);
    expect(intersectsTimelineMarquee(cue, 150, 50)).toBe(true);
    expect(intersectsTimelineMarquee(cue, 201, 300)).toBe(false);
  });
});
