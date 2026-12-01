import { describe, expect, it, vi } from "vitest";

import {
  anchorScroll,
  createTimeline,
  defineTimelineFeature,
  type OverlaySource,
  overlaysFeature,
  type RangeConstraint,
  standardTimelineFeatures,
  timelineFeatures,
  TimelineUsageError,
  viewportFeature,
} from "../../src/index.ts";

const interval = (id: string, trackId: string, start: number, end: number) =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;

const create = (count = 100) =>
  createTimeline({
    features: standardTimelineFeatures(),
    tracks: Array.from(
      { length: count },
      (_, index) => ({ id: `t${index}`, type: "track", data: { label: `T${index}` } }) as const,
    ),
    items: [
      interval("long", "t0", 0, 1_000),
      interval("before", "t0", 0, 100),
      interval("inside", "t0", 120, 130),
      interval("after", "t0", 200, 300),
      { id: "point", type: "point", trackId: "t0", data: { time: 150 } },
    ],
    getTrackLayout: (track) => ({
      height: track.id === "t1" ? 100 : 20,
      overlap: { mode: "overlay" },
    }),
    initialState: {
      range: { start: 100, end: 200 },
      viewportSize: { width: 1_000, height: 200 },
    },
    rowOverscan: 0,
    itemOverscan: 0,
  });

describe("viewportFeature", () => {
  it("starts at the content, or a default range without any", () => {
    const features = standardTimelineFeatures();
    const track = { id: "t", type: "track", data: { label: "T" } } as const;
    const empty = createTimeline({ features, tracks: [], items: [] });
    const filled = createTimeline({
      features,
      tracks: [track],
      items: [interval("x", "t", 100, 200)],
    });

    expect(empty.getRange()).toEqual({ start: 0, end: 100 });
    expect(filled.getRange()).toEqual({ start: 95, end: 205 });
  });

  it("has no scale until it has a width", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [],
      items: [],
    });
    expect(timeline.getTimeScale()).toBeUndefined();
    expect(timeline.getTicks()).toEqual([]);

    timeline.setViewportSize({ width: 200, height: 50 });
    expect(timeline.getTimeScale()?.toX(50)).toBe(100);
    expect(timeline.getTicks(100).length).toBeGreaterThan(0);
  });

  it("zooms around an anchor, within limits", () => {
    const timeline = create();
    timeline.zoomBy(0.5, 100);
    expect(timeline.getRange()).toEqual({ start: 100, end: 150 });

    timeline.setOptions((options) => ({ ...options, rangeLimits: { maxDuration: 60, min: 100 } }));
    timeline.zoomBy(10, 100);
    expect(timeline.getRange()).toEqual({ start: 100, end: 160 });
    timeline.panBy(-1_000);
    expect(timeline.getRange()).toEqual({ start: 100, end: 160 });
  });

  it("refuses ranges that are empty", () => {
    expect(() => create().zoomTo({ start: 5, end: 5 })).toThrow(TimelineUsageError);
  });

  it("goes through the constraints features contribute", () => {
    const whole: RangeConstraint = {
      constrain: ({ range }) => ({ start: Math.round(range.start), end: Math.round(range.end) }),
    };
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        whole: defineTimelineFeature({
          name: "whole",
          dependencies: [viewportFeature],
          contributions: { rangeConstraints: { whole } },
        }),
      }),
      tracks: [],
      items: [],
    });
    timeline.zoomTo({ start: 0.4, end: 9.6 });

    expect(timeline.getRange()).toEqual({ start: 0, end: 10 });
  });

  it("is not moved by data being refreshed", () => {
    const timeline = create();
    timeline.setScrollTop(40);
    timeline.setOptions((options) => ({
      ...options,
      items: [interval("new", "t0", 5_000, 6_000)],
    }));

    expect(timeline.getRange()).toEqual({ start: 100, end: 200 });
    expect(timeline.getState().scrollTop).toBe(40);
  });

  it("fits content and items, hidden ones included", () => {
    const timeline = create();
    timeline.setOptions((options) => ({ ...options, fitPadding: 0 }));
    timeline.fitToContent();
    expect(timeline.getRange()).toEqual({ start: 0, end: 1_000 });

    timeline.zoomToItems(["inside", "after", "nothing"]);
    expect(timeline.getRange()).toEqual({ start: 120, end: 300 });
  });

  it("reveals a range by moving as little as it can", () => {
    const timeline = create();
    timeline.revealRange({ start: 190, end: 220 });
    expect(timeline.getRange()).toEqual({ start: 120, end: 220 });
    timeline.revealRange({ start: 130, end: 140 });
    expect(timeline.getRange()).toEqual({ start: 120, end: 220 });
    timeline.revealRange({ start: 0, end: 500 });
    expect(timeline.getRange()).toEqual({ start: 0, end: 100 });
  });
});

describe("viewFeature", () => {
  it("gives the rows in sight, whatever their heights", () => {
    const timeline = create();
    expect(timeline.getViewRows().map(({ track }) => track.id)).toEqual([
      "t0",
      "t1",
      "t2",
      "t3",
      "t4",
      "t5",
      // It only touches what is in sight.
      "t6",
    ]);

    timeline.setScrollTop(110);
    expect(timeline.getViewRows()[0]?.track.id).toBe("t1");
    timeline.setScrollTop(1_000_000);
    expect(timeline.getViewRows().map(({ track }) => track.id)).toEqual(["t99"]);
  });

  it("gives no row until it has a height", () => {
    const timeline = create();
    timeline.setViewportSize({ width: 100, height: 0 });

    expect(timeline.getViewRows()).toEqual([]);
  });

  it("gives what is in the range shown, clipped to it", () => {
    const items = create().getViewItems("t0");

    expect(
      items.map(({ id, x, width, clippedStart, clippedEnd }) => [
        id,
        x,
        width,
        clippedStart,
        clippedEnd,
      ]),
    ).toEqual([
      ["long", 0, 1_000, true, true],
      ["inside", 200, 100, false, false],
      ["point", 500, 0, false, false],
    ]);
  });

  it("tells what is drawn out of sight, for labels to stay in it", () => {
    const timeline = create();
    timeline.setOptions((options) => ({ ...options, itemOverscan: 50 }));
    timeline.zoomTo({ start: 122, end: 222 });

    expect(
      timeline
        .getViewItems("t0")
        .map(({ id, x, insetStart, insetEnd }) => [id, x, insetStart, insetEnd]),
    ).toEqual([
      ["long", -50, 50, 50],
      ["inside", -20, 20, 0],
      ["point", 280, 0, 0],
      ["after", 780, 0, 50],
    ]);
  });

  it("tells which times it gives of an item", () => {
    const [long, inside] = create().getViewItems("t0");

    expect(long?.drawn).toEqual({ start: 100, end: 200 });
    expect(inside?.drawn).toEqual({ start: 120, end: 130 });
  });

  it("gives the same items, in the same lanes, while panning over them", () => {
    const timeline = create();
    const before = timeline.getViewItems("t0").find(({ id }) => id === "inside");
    expect(timeline.getViewItems("t0")).toBe(timeline.getViewItems("t0"));

    timeline.panBy(15);
    const after = timeline.getViewItems("t0").find(({ id }) => id === "inside");
    expect([after?.lane, after?.top]).toEqual([before?.lane, before?.top]);
  });

  it("gives what is in any range, as a scan of every item does", () => {
    const items = Array.from({ length: 300 }, (_, index) => {
      const start = (index * 7_919) % 1_000;

      return interval(`i${index}`, "t0", start, start + (index % 37 === 0 ? 400 : index % 23));
    });
    const timeline = create(1);
    timeline.setOptions((options) => ({ ...options, items }));

    for (const start of [-10, 0, 133, 500, 990, 1_300]) {
      const end = start + 25;
      timeline.zoomTo({ start, end });
      const expected = items.filter(({ data }) =>
        data.start === data.end
          ? data.start >= start && data.start <= end
          : data.start < end && data.end > start,
      );

      expect(
        timeline
          .getViewItems("t0")
          .map(({ id }) => id)
          .toSorted(),
      ).toEqual(expected.map(({ id }) => id).toSorted());
    }
  });

  it("finds the items at a point, covered ones after those over them", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [{ id: "t", type: "track", data: { label: "T" } }],
      items: [interval("under", "t", 0, 10), interval("over", "t", 5, 20)],
      defaultTrackLayout: { height: 40, overlap: { mode: "overlay" } },
    });

    expect(timeline.getItemsAt(7, 10).map(({ id }) => id)).toEqual(["over", "under"]);
    expect(timeline.getItemsAt(2, 10).map(({ id }) => id)).toEqual(["under"]);
    expect(timeline.getItemsAt(10, 10).map(({ id }) => id)).toEqual(["over"]);
    expect(timeline.getItemsAt(7, 41)).toEqual([]);
  });

  it("scrolls to tracks, and to what hides them", () => {
    const timeline = create();
    timeline.scrollToTrack("t50");
    expect(timeline.getState().scrollTop).toBe(100 + 50 * 20 - 200);
    timeline.scrollToTrack("t49");
    expect(timeline.getState().scrollTop).toBe(100 + 50 * 20 - 200);
    timeline.scrollToTrack("t3", "start");
    expect(timeline.getState().scrollTop).toBe(140);
  });

  it("reveals items, as one change", () => {
    const timeline = create();
    const listener = vi.fn();
    timeline.setOptions((options) => ({
      ...options,
      items: [interval("away", "t80", 5_000, 5_010)],
    }));
    timeline.subscribe(listener);
    timeline.revealItem("away");

    expect(listener).toHaveBeenCalledOnce();
    expect(timeline.getViewRows().some(({ track }) => track.id === "t80")).toBe(true);
    expect(timeline.getViewItems("t80").map(({ id }) => id)).toEqual(["away"]);
    expect(() => timeline.revealItem("nothing")).toThrow(TimelineUsageError);
  });
});

describe("anchorScroll", () => {
  it("keeps the first row shown in place while those above change", () => {
    const timeline = create();
    const before = timeline.getLayoutModel();
    timeline.setOptions((options) => ({
      ...options,
      getTrackLayout: (track) => ({
        height: track.id === "t0" ? 220 : 20,
        overlap: { mode: "overlay" },
      }),
    }));
    const after = timeline.getLayoutModel();

    expect(anchorScroll(before, after, 0)).toBe(0);
    // t2 was at 120, and t1, whose top is at 20, is now at 220.
    expect(anchorScroll(before, after, 125)).toBe(245);
  });
});

describe("overlaysFeature", () => {
  it("draws the application's, the cursor, markers and the selected region", () => {
    const timeline = create();
    timeline.setOptions((options) => ({
      ...options,
      overlays: [
        { id: "night", kind: "range", range: { start: 0, end: 110 }, layer: "background" },
        { id: "gone", kind: "line", time: 5, layer: "background" },
      ],
      markers: [{ id: "m", time: 150, label: "Release" }],
    }));
    timeline.setCursor(120);
    timeline.selectRange({ start: 190, end: 400 }, ["t1"]);

    expect(timeline.getViewOverlays().map(({ key, x, width }) => [key, x, width])).toEqual([
      [":night", 0, 100],
      ["cursor:cursor", 200, 0],
      ["markers:m", 500, 0],
      ["selection:t1", 900, 100],
    ]);
  });

  it("asks each source again only when what it read changes", () => {
    const getOverlays = vi.fn<OverlaySource["getOverlays"]>(() => []);
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        counted: defineTimelineFeature({
          name: "counted",
          dependencies: [overlaysFeature],
          contributions: { overlaySources: { counted: { getOverlays } } },
        }),
      }),
      tracks: [],
      items: [],
      initialState: { viewportSize: { width: 100, height: 100 } },
    });
    timeline.getViewOverlays();
    timeline.setCursor(5);
    timeline.panBy(1);
    timeline.getViewOverlays();

    expect(getOverlays).toHaveBeenCalledOnce();
  });
});

describe("cursorFeature", () => {
  it("moves to times the unit allows", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [],
      items: [],
      timeAdapter: {
        unit: "frame",
        defaultDuration: 100,
        minDuration: 1,
        format: String,
        formatDuration: String,
        getTicks: () => [],
        quantize: Math.round,
      },
    });
    timeline.setCursor(4.6);
    expect(timeline.getCursor()).toBe(5);
    timeline.setCursor(null);
    expect(timeline.getCursor()).toBeNull();
    expect(() => timeline.setCursor(Infinity)).toThrow("It must be finite, or null.");
  });

  it("is proposed to the application owning it", () => {
    const onCursorChange = vi.fn();
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [],
      items: [],
      state: { cursor: null },
      onCursorChange,
    });
    timeline.setCursor(4);

    expect(onCursorChange.mock.calls).toEqual([[4]]);
    expect(timeline.getCursor()).toBeNull();
  });
});
