import { describe, expect, it } from "vitest";

import { createTimeline, timelineFeatures, viewerFeatures } from "@timeline/core";

import { commentsFeature } from "../src/comments.ts";
import { type HeartbeatSource, heartbeatsFeature } from "../src/heartbeats.ts";
import { recordingsFeature } from "../src/recordings.ts";
import { recurrenceFeature } from "../src/recurrence.ts";
import { searchFeature } from "../src/search.ts";
import { waterfallFeature } from "../src/waterfall.ts";

const features = timelineFeatures({
  ...viewerFeatures(),
  recordings: recordingsFeature,
  recurrence: recurrenceFeature,
  search: searchFeature,
  waterfall: waterfallFeature,
  heartbeats: heartbeatsFeature,
  comments: commentsFeature,
});

const createHeartbeats = () => {
  const listeners = new Set<(trackId: string, time: number) => void>();
  const heartbeats: HeartbeatSource = {
    subscribe: (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
  };

  return {
    heartbeats,
    listeners,
    beat: (trackId: string, time: number) => {
      for (const listener of listeners) listener(trackId, time);
    },
  };
};

const create = () => {
  const source = createHeartbeats();
  const timeline = createTimeline({
    features,
    tracks: [
      { id: "r1", type: "recorder", data: { name: "Recorder 1", channels: 2 } },
      { id: "r2", type: "recorder", data: { name: "Recorder 2", channels: 8 } },
    ],
    items: [
      { id: "live", type: "recording", trackId: "r1", data: { startedAt: 10 } },
      { id: "done", type: "recording", trackId: "r1", data: { startedAt: 60, stoppedAt: 90 } },
      { id: "down", type: "maintenance", trackId: "r1", data: { from: 0, until: 200 } },
      { id: "news", type: "recurring", trackId: "r2", data: { start: 5, duration: 10, every: 40 } },
    ],
    heartbeats: source.heartbeats,
    initialState: {
      range: { start: 0, end: 200 },
      viewportSize: { width: 200, height: 400 },
    },
    getSearchText: (item) => (item.type === "recurring" ? `repeats ${item.id}` : item.id),
  });

  return { timeline, ...source };
};

describe("recordingsFeature", () => {
  it("declares records laid out, selected and narrowed as built-in ones are", () => {
    const { timeline } = create();
    const row = timeline.getTrackRow("r1");
    expect(row?.height).toBe(72);
    expect(row?.items.map(({ id, role, height }) => [id, role, height])).toEqual([
      ["live", "normal", 72],
      ["done", "normal", 72],
      ["down", "background", 72],
    ]);

    timeline.selectItem("down");
    expect(timeline.getSelection().items).toEqual([]);

    const item = timeline.getItem("done");
    expect(item?.type === "recording" ? item.data.stoppedAt : undefined).toBe(90);
  });
});

describe("recurrenceFeature", () => {
  it("presents the occurrences of the range shown, which can be selected and drawn", () => {
    const { timeline } = create();
    expect(timeline.getViewItems("r2").map(({ id, x }) => [id, x])).toEqual([
      ["news", 5],
      ["news:1", 45],
      ["news:2", 85],
      ["news:3", 125],
      ["news:4", 165],
    ]);

    timeline.selectItem("news:3");
    expect(timeline.isItemSelected("news:3")).toBe(true);
  });

  it("is bounded by the range shown, and by its option", () => {
    const { timeline } = create();
    timeline.zoomTo({ start: 4_000, end: 4_100 });
    expect(timeline.getVisibleItems("r2").map(({ id }) => id)).toEqual([
      "news",
      "news:100",
      "news:101",
      "news:102",
    ]);

    timeline.setOptions((options) => ({ ...options, maxOccurrences: 1 }));
    expect(timeline.getVisibleItems("r2").map(({ id }) => id)).toEqual(["news", "news:100"]);
  });
});

describe("searchFeature", () => {
  it("shows what is found, wherever it comes from, and only its tracks", () => {
    const { timeline } = create();
    timeline.setSearch("REPEATS");

    expect(timeline.getLayoutModel().rows.map(({ track }) => track.id)).toEqual(["r2"]);
    expect(timeline.getViewItems("r2")).toHaveLength(5);

    timeline.setSearch("done");
    expect(timeline.getViewItems("r1").map(({ id }) => id)).toEqual(["done"]);
  });
});

describe("waterfallFeature", () => {
  it("lays out tracks that name it", () => {
    const { timeline } = create();
    timeline.setOptions((options) => ({
      ...options,
      getTrackLayout: (track) =>
        track.data.channels > 2
          ? { overlap: { mode: "custom", strategy: "waterfall", options: { step: 10 } } }
          : undefined,
    }));

    expect(timeline.getTrackRow("r2")).toMatchObject({ height: 50 });
    expect(timeline.getTrackRow("r2")?.items.map(({ top }) => top)).toEqual([0, 10, 20, 30, 40]);
  });
});

describe("heartbeatsFeature", () => {
  it("extends items in progress to when their track was heard of, while active", () => {
    const { timeline, beat, listeners } = create();
    const deactivate = timeline.activate();
    expect(timeline.getResolvedExtent("live")?.end).toBe(10);

    beat("r1", 70);
    expect(timeline.getTrackRow("r1")?.items[0]?.end).toBe(70);
    expect(timeline.getViewOverlays().map(({ key, x }) => [key, x])).toEqual([
      ["heartbeats:r1", 70],
    ]);

    deactivate();
    expect(listeners.size).toBe(0);
  });

  it("touches neither the content nor the rows of other tracks", () => {
    const { timeline, beat } = create();
    timeline.activate();
    const [items, row] = [timeline.getItems(), timeline.getTrackRow("r2")];
    beat("r1", 80);

    expect(timeline.getItems()).toBe(items);
    expect(timeline.getTrackRow("r2")).toBe(row);
  });
});

describe("commentsFeature", () => {
  it("keeps comments with their item, shown as markers", () => {
    const { timeline } = create();
    timeline.addComment({ id: "1", itemId: "done", time: 70, text: "Check the sound" });
    expect(
      timeline.getViewOverlays().map(({ overlay }) => [overlay.label, overlay.trackId]),
    ).toEqual([["Check the sound", "r1"]]);

    timeline.setOptions((options) => ({
      ...options,
      items: options.items.filter(({ id }) => id !== "done"),
    }));
    expect(timeline.getState().comments).toEqual([]);
  });

  it("refuses empty comments", () => {
    const { timeline } = create();

    expect(() => timeline.addComment({ id: "1", itemId: "done", time: 70, text: " " })).toThrow(
      "A comment is empty.",
    );
  });
});
