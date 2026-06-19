import { describe, expect, test } from "bun:test";

import { SnapTargetsModule } from "./modules/snap-targets-module";
import { Timeline } from "./timeline";

describe("Timeline.fitRange", () => {
  test("fits content with padding and positions the viewport at its start", () => {
    const timeline = new Timeline({
      minVisibleRange: 1_000,
      maxVisibleRange: 10_000,
    });

    timeline.fitRange(2_000, 6_000, 0.1);

    expect(timeline.getVisibleRange()).toBe(4_800);
    expect(timeline.getBounds().start).toBe(1_600);
    expect(timeline.getBounds().end).toBe(6_400);
  });

  test("expands the maximum range when fitting longer content", () => {
    const timeline = new Timeline({
      minVisibleRange: 1_000,
      maxVisibleRange: 10_000,
    });

    timeline.fitRange(0, 20_000, 0);

    expect(timeline.getVisibleRange()).toBe(20_000);
    expect(timeline.getViewport().getMaxVisibleRange()).toBe(20_000);
  });
});

describe("SnapTargetsModule", () => {
  test("finds a nearby target while honoring exclusions", () => {
    const snapping = new SnapTargetsModule();
    snapping.setTargets([
      { id: "cue-a.end", type: "cue", time: 2_000 },
      { id: "cue-b.start", type: "cue", time: 2_100 },
    ]);

    expect(snapping.getClosestTargetWithin(2_020, 100, undefined, ["cue-a.end"])?.id).toBe(
      "cue-b.start",
    );
    expect(snapping.getClosestTargetWithin(2_020, 50, undefined, ["cue-a.end"])).toBeNull();
  });
});
