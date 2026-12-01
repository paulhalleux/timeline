import { describe, expect, it, vi } from "vitest";

import {
  assignLanes,
  createTimeline,
  type IntervalData,
  LAYOUT_CODES,
  type LayoutStrategy,
  type OverlapPolicy,
  standardTimelineFeatures,
  timelineFeatures,
  defineTimelineFeature,
  layoutFeature,
  type TrackLayout,
} from "../../src/index.ts";

const A = { start: 0, end: 60 };
const B = { start: 20, end: 85 };
const C = { start: 45, end: 70 };
const D = { start: 90, end: 120 };

type Items = Readonly<Record<string, IntervalData>>;

const toItems = (items: Items) =>
  Object.entries(items).map(
    ([id, data]) => ({ id, type: "interval", trackId: "t", data }) as const,
  );
const toTracks = (...ids: readonly string[]) =>
  ids.map((id) => ({ id, type: "track", data: { label: id } }) as const);

const create = (
  overlap: OverlapPolicy,
  items: Items = { A, B, C, D },
  layout: Partial<TrackLayout> = {},
) =>
  createTimeline({
    features: standardTimelineFeatures(),
    tracks: [{ id: "t", type: "track", data: { label: "T" } }],
    items: toItems(items),
    getTrackLayout: () => ({ height: 60, overlap, ...layout }),
  });

const getBoxes = (timeline: ReturnType<typeof create>) => {
  const row = timeline.getTrackRow("t");

  return {
    height: row?.height,
    boxes: Object.fromEntries((row?.items ?? []).map(({ id, top, height }) => [id, [top, height]])),
  };
};

const getCodes = (timeline: ReturnType<typeof create>) =>
  timeline.getLayoutModel().diagnostics.map(({ code }) => code);

describe("assignLanes", () => {
  const toIntervals = (items: readonly (readonly [string, number, number])[]) =>
    items.map(([id, start, end]) => ({ id, start, end }));

  it("reuses the lane of an interval that only touches the next", () => {
    const { lanes, componentLanes } = assignLanes(
      toIntervals([
        ["a", 0, 10],
        ["b", 10, 20],
      ]),
    );

    expect([...lanes.values()]).toEqual([0, 0]);
    expect(componentLanes).toEqual([1, 1]);
  });

  it("orders equal starts by end then id, whatever order they are given in", () => {
    const intervals = toIntervals([
      ["c", 0, 5],
      ["b", 0, 5],
      ["a", 0, 9],
    ]);
    const expected = { b: 0, c: 1, a: 2 };

    expect(Object.fromEntries(assignLanes(intervals).lanes)).toEqual(expected);
    expect(Object.fromEntries(assignLanes(intervals.toReversed()).lanes)).toEqual(expected);
  });

  it("gives the first free lane in nested overlaps", () => {
    const { lanes } = assignLanes(
      toIntervals([
        ["outer", 0, 100],
        ["first", 10, 20],
        ["second", 15, 40],
        ["third", 20, 30],
      ]),
    );

    expect(Object.fromEntries(lanes)).toEqual({ outer: 0, first: 1, second: 2, third: 1 });
  });

  it("counts the lanes of disconnected components apart", () => {
    const { components, componentLanes, laneCount } = assignLanes(
      toIntervals([
        ["a", 0, 10],
        ["b", 5, 12],
        ["c", 20, 30],
      ]),
    );

    expect(Object.fromEntries(components)).toEqual({ a: 0, b: 0, c: 1 });
    expect([componentLanes, laneCount]).toEqual([[2, 1], 2]);
  });

  it("never puts overlapping intervals in a lane, using as many lanes as overlap at most", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;

      return seed / 2_147_483_647;
    };
    const intervals = Array.from({ length: 400 }, (_, index) => {
      const start = Math.floor(random() * 1_000);

      return { id: `i${index}`, start, end: start + 1 + Math.floor(random() * 60) };
    });
    const { lanes, laneCount } = assignLanes(intervals);

    for (let lane = 0; lane < laneCount; lane += 1) {
      const sorted = intervals
        .filter(({ id }) => lanes.get(id) === lane)
        .toSorted((left, right) => left.start - right.start);
      for (const [index, { end }] of sorted.entries()) {
        expect(sorted[index + 1]?.start ?? Infinity).toBeGreaterThanOrEqual(end);
      }
    }

    const concurrency = intervals.map(
      ({ start }) => intervals.filter((other) => other.start <= start && other.end > start).length,
    );
    expect(laneCount).toBe(Math.max(...concurrency));
  });
});

describe("overlap policies", () => {
  it("overlay: items fill the track", () => {
    expect(getBoxes(create({ mode: "overlay" }))).toEqual({
      height: 60,
      boxes: { A: [0, 60], B: [0, 60], C: [0, 60], D: [0, 60] },
    });
  });

  it("stack: the track grows", () => {
    expect(getBoxes(create({ mode: "stack" }))).toEqual({
      height: 180,
      boxes: { A: [0, 60], B: [60, 60], C: [120, 60], D: [0, 60] },
    });
    expect(getBoxes(create({ mode: "stack", laneHeight: 10, laneGap: 2 }))).toEqual({
      height: 60,
      boxes: { A: [0, 10], B: [12, 10], C: [24, 10], D: [0, 10] },
    });
  });

  it("share: lanes divide the height of the track", () => {
    expect(getBoxes(create({ mode: "share" }))).toEqual({
      height: 60,
      boxes: { A: [0, 20], B: [20, 20], C: [40, 20], D: [0, 20] },
    });
  });

  it("share: what overlaps nothing can fill the track", () => {
    expect(getBoxes(create({ mode: "share", allocation: "component" }))).toEqual({
      height: 60,
      boxes: { A: [0, 20], B: [20, 20], C: [40, 20], D: [0, 60] },
    });
  });

  it("share: items take the lanes below theirs that are free for all of their time", () => {
    const { boxes } = getBoxes(
      create(
        { mode: "share", expandIntoFreeLanes: true },
        {
          A: { start: 0, end: 60 },
          B: { start: 20, end: 85 },
          C: { start: 45, end: 70 },
          D: { start: 90, end: 120 },
          E: { start: 70, end: 80 },
        },
      ),
    );

    expect(boxes).toEqual({ A: [0, 20], B: [20, 20], C: [40, 20], D: [0, 60], E: [0, 20] });
    expect(
      create({ mode: "share", expandIntoFreeLanes: true, laneGap: 3 })
        .getTrackRow("t")
        ?.items.find(({ id }) => id === "D"),
    ).toMatchObject({ top: 0, height: 60, laneSpan: 3 });
  });

  it("share: lanes and gaps add up to the height", () => {
    const { boxes } = getBoxes(create({ mode: "share", laneGap: 2 }));
    const [top = 0, height = 0] = boxes["C"] ?? [];

    expect(height).toBeCloseTo(18.67, 2);
    expect(top + height).toBeCloseTo(60);
  });

  it("share: the track grows to the least height of lanes, unless they shrink", () => {
    expect(getBoxes(create({ mode: "share", minLaneHeight: 30, laneGap: 5 })).height).toBe(100);
    expect(
      getBoxes(create({ mode: "share", minLaneHeight: 30, overflow: "compress" })).height,
    ).toBe(60);
  });

  it("share: gaps leaving no place are dropped, and reported", () => {
    const timeline = create({ mode: "share", laneGap: 50 });

    expect(getBoxes(timeline).boxes["C"]).toEqual([40, 20]);
    expect(getCodes(timeline)).toEqual([LAYOUT_CODES.GAPS_DROPPED]);
  });

  it("cascade: each item is lower, and the track grows to their least height", () => {
    expect(getBoxes(create({ mode: "cascade", offset: 10 }))).toEqual({
      height: 60,
      boxes: { A: [0, 40], B: [10, 40], C: [20, 40], D: [0, 60] },
    });
    expect(getBoxes(create({ mode: "cascade", offset: 30, minItemHeight: 20 })).height).toBe(80);
  });

  it("fixed: lanes are those the application says", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [{ id: "t", type: "track", data: { label: "T" } }],
      items: toItems({ A, B, C, D }),
      defaultTrackLayout: {
        height: 60,
        overlap: { mode: "fixed", laneCount: 2, collision: "diagnostic" },
      },
      getItemLayout: ({ id }) => ({ lane: id === "C" ? 7 : id.charCodeAt(0) % 2 }),
    });

    expect(getBoxes(timeline).boxes).toEqual({ A: [30, 30], B: [0, 30], C: [0, 30], D: [0, 30] });
    expect(timeline.getLayoutModel().diagnostics.map(({ code, item }) => [code, item])).toEqual([
      [LAYOUT_CODES.INVALID_LANE, "C"],
      [LAYOUT_CODES.LANE_COLLISION, "C"],
    ]);
  });

  it("leave the padding of the track free", () => {
    expect(
      getBoxes(create({ mode: "share" }, { A, B }, { padding: { top: 10, bottom: 10 } })),
    ).toEqual({ height: 60, boxes: { A: [10, 20], B: [30, 20] } });
  });

  it.each<OverlapPolicy>([
    { mode: "overlay" },
    { mode: "stack", laneGap: 4 },
    { mode: "share", laneGap: 500 },
    { mode: "share", allocation: "component", minLaneHeight: 90 },
    { mode: "cascade", offset: 900 },
    { mode: "fixed", laneCount: 0, laneGap: 80 },
  ])("never give negative places: %o", (overlap) => {
    for (const height of [0, 1, 60]) {
      const row = create(overlap, undefined, { height }).getTrackRow("t");

      expect(row?.items.every((placed) => placed.top >= 0 && placed.height >= 0)).toBe(true);
      expect(row?.items.every((placed) => placed.top + placed.height <= row.height + 1e-9)).toBe(
        true,
      );
    }
  });
});

describe("layoutFeature", () => {
  it("gives points no place among others", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [{ id: "t", type: "track", data: { label: "T" } }],
      items: [
        { id: "A", type: "interval", trackId: "t", data: A },
        { id: "p", type: "point", trackId: "t", data: { time: 30 } },
      ],
      defaultTrackLayout: { height: 60, overlap: { mode: "share" } },
    });

    expect(timeline.getTrackRow("t")?.items.map(({ id, height }) => [id, height])).toEqual([
      ["A", 60],
      ["p", 60],
    ]);
  });

  it("gives backgrounds and foregrounds no lane, and paints them below and above", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: [{ id: "t", type: "track", data: { label: "T" } }],
      items: toItems({ front: A, back: A, low: A, high: A }),
      defaultTrackLayout: { height: 60, overlap: { mode: "share" } },
      getItemLayout: ({ id }) => {
        if (id === "front") return { role: "foreground" };
        if (id === "back") return { role: "background" };

        return { priority: id === "high" ? 1 : 0 };
      },
    });
    const items = timeline.getTrackRow("t")?.items ?? [];

    expect(items.map(({ id, height }) => [id, height])).toEqual([
      ["front", 60],
      ["back", 60],
      ["low", 30],
      ["high", 30],
    ]);
    expect(
      items.toSorted((left, right) => left.paintOrder - right.paintOrder).map(({ id }) => id),
    ).toEqual(["back", "low", "high", "front"]);
    expect(timeline.isItemSelectable("back")).toBe(false);
  });

  it("ends open items at the horizon, and not before they start", () => {
    const timeline = create(
      { mode: "share" },
      { live: { start: 10 }, reserved: { start: 50, end: 80 } },
    );
    const getLive = () => timeline.getTrackRow("t")?.items[0];

    expect(getLive()).toMatchObject({ kind: "open", start: 10, end: 10 });
    expect(getBoxes(timeline).boxes["live"]).toEqual([0, 60]);

    timeline.setOptions((options) => ({ ...options, openEnd: 60 }));
    expect(getLive()).toMatchObject({ kind: "open", start: 10, end: 60 });
    expect(getBoxes(timeline).boxes["live"]).toEqual([0, 30]);

    timeline.setOptions((options) => ({ ...options, openEnd: 5 }));
    expect(getLive()).toMatchObject({ start: 10, end: 10 });
    expect(
      timeline.getExtent({ id: "x", type: "interval", trackId: "t", data: { start: 10 } }),
    ).toEqual({ kind: "open", start: 10 });
  });

  it("is the same while panning, zooming, selecting, and moving the cursor", () => {
    const timeline = create({ mode: "stack" });
    const before = timeline.getLayoutModel();
    timeline.zoomTo({ start: 50, end: 60 });
    timeline.panBy(10);
    timeline.selectItem("A");
    timeline.setCursor(12);

    expect(timeline.getLayoutModel()).toBe(before);
  });

  it("is the same when callbacks given anew say the same", () => {
    const timeline = create({ mode: "stack" });
    const before = timeline.getLayoutModel();
    timeline.setOptions((options) => ({
      ...options,
      getTrackLayout: () => ({ height: 60, overlap: { mode: "stack" } }),
    }));

    expect(timeline.getLayoutModel()).toBe(before);
  });

  it("only lays out again the tracks that change", () => {
    const strategy = { arrange: vi.fn(({ height }) => ({ height, placements: new Map() })) };
    const feature = defineTimelineFeature({
      name: "counted",
      dependencies: [layoutFeature],
      contributions: { layoutStrategies: { counted: strategy } },
    });
    const items = ["a", "b"].map((trackId) => ({
      id: trackId,
      type: "interval" as const,
      trackId,
      data: A,
    }));
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), feature }),
      tracks: toTracks("a", "b"),
      items,
      defaultTrackLayout: { overlap: { mode: "custom", strategy: "counted" } },
    });
    const before = timeline.getTrackRow("a");
    expect(strategy.arrange).toHaveBeenCalledTimes(2);

    timeline.setOptions((options) => ({
      ...options,
      items: items.map((item) => (item.id === "b" ? { ...item, data: B } : item)),
    }));
    expect(timeline.getTrackRow("a")).toBe(before);
    expect(strategy.arrange).toHaveBeenCalledTimes(3);
  });

  it("only lays out again tracks with open items when the horizon moves", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks("live", "done"),
      items: [
        { id: "x", type: "interval", trackId: "live", data: { start: 0 } },
        { id: "y", type: "interval", trackId: "done", data: A },
      ],
      openEnd: 10,
    });
    const done = timeline.getTrackRow("done");
    const live = timeline.getTrackRow("live");
    timeline.setOptions((options) => ({ ...options, openEnd: 20 }));

    expect(timeline.getTrackRow("done")).toBe(done);
    expect(timeline.getTrackRow("live")).not.toBe(live);
  });

  it("checks what contributed strategies give", () => {
    const strategy: LayoutStrategy = {
      arrange: ({ items, height }) => ({
        height,
        placements: new Map(
          items.filter(({ id }) => id !== "A").map(({ id }) => [id, { top: 0, height: -5 }]),
        ),
      }),
    };
    const feature = defineTimelineFeature({
      name: "broken",
      dependencies: [layoutFeature],
      contributions: { layoutStrategies: { broken: strategy } },
    });
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), feature }),
      tracks: [{ id: "t", type: "track", data: { label: "T" } }],
      items: toItems({ A, B }),
      defaultTrackLayout: { height: 60, overlap: { mode: "custom", strategy: "broken" } },
    });

    expect(timeline.getTrackRow("t")?.items.map(({ height }) => height)).toEqual([60, 60]);
    expect(timeline.getLayoutModel().diagnostics.map(({ code }) => code)).toEqual([
      LAYOUT_CODES.OMITTED_ITEM,
      LAYOUT_CODES.INVALID_PLACEMENT,
    ]);
  });

  it("overlays items of a strategy no feature contributes, and reports it", () => {
    const timeline = create({ mode: "custom", strategy: "missing" });

    expect(getBoxes(timeline).boxes["A"]).toEqual([0, 60]);
    expect(getCodes(timeline)).toEqual([LAYOUT_CODES.UNKNOWN_STRATEGY]);
  });

  it("takes layouts from definitions, then the application, then rules", () => {
    const rules = defineTimelineFeature({
      name: "rules",
      dependencies: [layoutFeature],
      contributions: {
        trackLayoutRules: {
          taller: {
            getLayout: ({ id }, _, { height }) => (id === "a" ? undefined : { height: height + 5 }),
          },
        },
      },
    });
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), rules }),
      tracks: toTracks("a", "b", "c"),
      items: [],
      trackTypes: { track: { layout: { height: 40 } } },
      getTrackLayout: ({ id }) => (id === "c" ? { height: 100 } : undefined),
    });

    expect(timeline.getLayoutModel().rows.map(({ top, height }) => [top, height])).toEqual([
      [0, 40],
      [40, 45],
      [85, 105],
    ]);
  });
});
