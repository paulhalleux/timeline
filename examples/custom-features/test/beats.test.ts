import { describe, expect, it } from "vitest";

import {
  commandFeatures,
  createTimeline,
  editableTimelineFeatures,
  genericEditingFeature,
  standardTimelineFeatures,
  timelineFeatures,
} from "@timeline/core";

import { beatsFeature } from "../src/beats.ts";

const create = () =>
  createTimeline({
    features: timelineFeatures({
      ...standardTimelineFeatures(),
      ...editableTimelineFeatures(),
      ...commandFeatures(),
      genericEditing: genericEditingFeature,
      beats: beatsFeature,
    }),
    tracks: [{ id: "t", type: "track", data: { label: "T" } }],
    items: [{ id: "x", type: "interval", trackId: "t", data: { start: 10, end: 14 } }],
    contentOwner: "timeline",
    beat: 7,
    initialState: {
      range: { start: 0, end: 100 },
      viewportSize: { width: 1_000, height: 200 },
    },
  });

describe("beatsFeature", () => {
  it("snaps edits to beats", () => {
    const timeline = create();
    const gesture = timeline.beginMove(["x"]);
    gesture.update({ delta: 10.8 });
    gesture.end();

    expect(timeline.getResolvedExtent("x")?.start).toBe(21);
  });

  it("gives a command, which a key runs", () => {
    const timeline = create();
    const press = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    timeline.setCursor(7);

    expect(timeline.handleKey({ ...press, key: "b" })).toBe(true);
    expect(timeline.getCursor()).toBe(14);
  });
});
