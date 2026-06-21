import { describe, expect, test } from "bun:test";

import {
  createTimelineRangePreview,
  exceedsTimelineCreateThreshold,
  projectTrackPointerToTime,
} from "./timeline-track-create-geometry";

describe("timeline track create geometry", () => {
  test("uses translated chunk coordinates without adding the visible start twice", () => {
    expect(
      projectTrackPointerToTime(
        {
          projectToUnit: (position) => 8_000 + position,
        },
        540,
        400,
      ),
    ).toBe(8_140);
    expect(
      createTimelineRangePreview(
        {
          projectToChunk: (time) => time - 8_000,
          unitToPx: (duration) => duration * 2,
        },
        8_100,
        8_200,
      ),
    ).toEqual({ left: 100, width: 200 });
  });

  test("requires a deliberate pixel drag independent of zoom", () => {
    expect(exceedsTimelineCreateThreshold(100, 105)).toBe(false);
    expect(exceedsTimelineCreateThreshold(100, 106)).toBe(true);
  });
});
