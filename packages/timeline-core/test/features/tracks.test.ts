import { describe, expect, it, vi } from "vitest";

import {
  aggregationFeature,
  aggregationFeatures,
  type AggregationPolicy,
  type AggregationStrategy,
  createTimeline,
  defineTimelineFeature,
  type ItemProjection,
  sizingFeature,
  standardTimelineFeatures,
  timelineFeatures,
  VISIBILITY_CODES,
  visibilityFeature,
} from "../../src/index.ts";

const toTracks = (parents: Readonly<Record<string, string | undefined>>) =>
  Object.entries(parents).map(
    ([id, parentId]) => ({ id, type: "track", data: { label: id, parentId } }) as const,
  );
const interval = (id: string, trackId: string, start: number, end?: number) =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;

const TREE = { root: undefined, a: "root", b: "a", other: undefined };
const ITEMS = [
  interval("own", "root", 0, 5),
  interval("a1", "a", 10, 20),
  interval("a2", "a", 15, 30),
  interval("b1", "b", 30, 40),
  interval("b2", "b", 60, 70),
  { id: "p", type: "point", trackId: "b", data: { time: 90 } },
  interval("x", "other", 0, 100),
] as const;

const create = (defaultAggregation?: AggregationPolicy) =>
  createTimeline({
    features: timelineFeatures({ ...standardTimelineFeatures(), ...aggregationFeatures() }),
    tracks: toTracks(TREE),
    items: ITEMS,
    getTrackParent: (track) => track.data.parentId,
    initialState: {
      range: { start: 0, end: 100 },
      viewportSize: { width: 100, height: 400 },
      expanded: { root: false },
    },
    defaultAggregation,
  });

const getSpans = (timeline: ReturnType<typeof create>, trackId = "root") =>
  timeline
    .getTrackRow(trackId)
    ?.items.filter(({ id }) => timeline.isAggregate(id))
    .map(({ start, end }) => [start, end]);

describe("aggregationFeature", () => {
  it.each<readonly [AggregationPolicy, readonly (readonly number[])[]]>([
    [{ mode: "hidden" }, []],
    [{ mode: "extent" }, [[10, 90]]],
    [
      { mode: "union" },
      [
        [10, 40],
        [60, 70],
      ],
    ],
    [{ mode: "union", gap: 20 }, [[10, 70]]],
    [
      { mode: "overlay" },
      [
        [10, 20],
        [15, 30],
        [30, 40],
        [60, 70],
        [90, 90],
      ],
    ],
    [{ mode: "density", bins: 8 }, [[10, 90]]],
  ])("summarizes what a collapsed track hides: %o", (policy, spans) => {
    expect(getSpans(create(policy))).toEqual(spans);
  });

  it("counts items along time, each in the parts it takes", () => {
    const timeline = create({ mode: "density", bins: 8 });
    const item = timeline.getVisibleItems("root").find(({ id }) => timeline.isAggregate(id));

    expect(item?.type === "aggregate" ? item.data.levels : undefined).toEqual([
      2, 1, 1, 0, 0, 1, 0, 1,
    ]);
  });

  it("keeps the items of the track, above its summary, which takes no lane", () => {
    const timeline = create();
    const row = timeline.getTrackRow("root");

    expect(row?.items.map(({ id, role }) => [id, role])).toEqual([
      ["own", "normal"],
      ["root:union:a1", "background"],
      ["root:union:b2", "background"],
    ]);
    expect(row?.height).toBe(32);
  });

  it("tells what a summary stands for", () => {
    const timeline = create();
    const item = timeline.getShownItem("root:union:a1");

    expect(item?.type === "aggregate" ? item.data.source : undefined).toEqual({
      tracks: ["a", "b"],
      items: ["a1", "a2", "b1"],
    });
  });

  it("shows nothing once expanded, and what is hidden further down", () => {
    const timeline = create();
    timeline.expandTrack("root");
    expect(getSpans(timeline)).toEqual([]);

    timeline.collapseTrack("a");
    expect(getSpans(timeline, "a")).toEqual([
      [30, 40],
      [60, 70],
    ]);
  });

  it("is drawn, and reached by keys, but not selected, fit, or part of the content", () => {
    const timeline = create();
    timeline.selectItem("x");
    timeline.selectItem("root:union:a1");
    expect(timeline.getSelection().items).toEqual(["x"]);
    expect(timeline.getContentModel().itemsById.has("root:union:a1")).toBe(false);
    expect(timeline.getContentExtent()).toEqual({ start: 0, end: 100 });

    expect(timeline.getViewItems("root").map(({ id }) => id)).toContain("root:union:a1");
    timeline.setFocused({ kind: "item", id: "own" });
    expect(timeline.moveFocus("next")).toEqual({ kind: "item", id: "root:union:a1" });
    timeline.expandTrack("root");
    expect(timeline.getFocused()).toBeUndefined();
  });

  it("summarizes what rules let be shown, whatever hides tracks", () => {
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        ...aggregationFeatures(),
        folded: defineTimelineFeature({
          name: "folded",
          dependencies: [visibilityFeature],
          contributions: {
            trackRules: {
              folded: { isVisible: ({ id }) => id !== "b", getStandIn: () => "other" },
            },
            itemRules: { early: { isVisible: ({ id }) => id !== "b2" } },
          },
        }),
      }),
      tracks: toTracks(TREE),
      items: ITEMS,
    });

    expect(timeline.getVisibleItems("other").map(({ id }) => id)).toEqual(["x", "other:union:b1"]);
  });

  it("follows the horizon, summarizing again only tracks with open items", () => {
    const aggregate = vi.fn<AggregationStrategy["aggregate"]>(() => []);
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        aggregation: aggregationFeature,
      }),
      tracks: toTracks({ live: undefined, l: "live", done: undefined, d: "done" }),
      items: [interval("open", "l", 0), interval("closed", "d", 0, 5)],
      getTrackParent: (track) => track.data.parentId,
      defaultExpanded: false,
      aggregationStrategies: { union: { aggregate } },
      openEnd: 10,
    });
    timeline.getLayoutModel();
    expect(aggregate).toHaveBeenCalledTimes(2);

    timeline.setOptions((options) => ({ ...options, openEnd: 20 }));
    timeline.getLayoutModel();
    expect(aggregate).toHaveBeenCalledTimes(3);
    expect(aggregate.mock.lastCall?.[0].items[0]?.extent.end).toBe(20);
  });

  it("keeps summaries that hold the same, so that their row is not laid out again", () => {
    const timeline = create();
    const row = timeline.getTrackRow("root");
    timeline.setOptions((options) => ({
      ...options,
      items: options.items.map((item) => (item.id === "a2" ? interval("a2", "a", 16, 30) : item)),
    }));

    expect(timeline.getTrackRow("root")).toBe(row);
  });

  it("takes the policy of the application, then of the type", () => {
    const timeline = create();
    timeline.setOptions((options) => ({
      ...options,
      getTrackAggregation: (track) =>
        track.id === "root" ? { mode: "custom", strategy: "missing" } : undefined,
    }));

    expect(getSpans(timeline)).toEqual([]);
  });
});

describe("itemProjections", () => {
  it("are refused ids that others have, and reported", () => {
    const projection: ItemProjection = {
      getItems: () => [interval("x", "root", 0, 1), interval("new", "root", 0, 1)],
    };
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks(TREE),
      items: ITEMS,
      itemProjections: { projection },
    });

    expect(timeline.getVisibleItems("root").map(({ id }) => id)).toEqual(["own", "new"]);
    expect(timeline.getVisibilityDiagnostics().map(({ code }) => code)).toEqual([
      VISIBILITY_CODES.DUPLICATE_PROJECTION_ID,
    ]);
  });
});

describe("sizingFeature", () => {
  const createSized = () =>
    createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), sizing: sizingFeature }),
      tracks: toTracks(TREE),
      items: ITEMS,
      getTrackLayout: (track) => ({
        height: track.id === "a" ? 50 : 30,
        overlap: { mode: "share" },
      }),
      trackTypes: { track: { sizing: { minHeight: 20, maxHeight: 200 } } },
    });
  const getHeight = (timeline: ReturnType<typeof createSized>, id: string) =>
    timeline.getTrackRow(id)?.height;

  it("gives tracks the height asked for, over that of the application, until it is reset", () => {
    const timeline = createSized();
    timeline.setTrackHeight("a", 80);
    expect([getHeight(timeline, "a"), getHeight(timeline, "b")]).toEqual([80, 30]);

    timeline.resetTrackHeight("a");
    expect(getHeight(timeline, "a")).toBe(50);
  });

  it("keeps heights within what the type of the track lets them be", () => {
    const timeline = createSized();
    timeline.setTrackHeight("a", 5);
    expect(getHeight(timeline, "a")).toBe(20);
    timeline.setTrackHeight("a", 5_000);
    expect(getHeight(timeline, "a")).toBe(200);
    expect(() => timeline.setTrackHeight("a", -1)).toThrow("not negative");
  });

  it("tells the height asked for from the one taken", () => {
    const timeline = createSized();
    timeline.setOptions((options) => ({
      ...options,
      getTrackLayout: () => undefined,
      defaultTrackLayout: { height: 30, overlap: { mode: "stack" } },
    }));
    timeline.setTrackHeight("a", 40);

    expect(timeline.getTrackRow("a")).toMatchObject({ baseHeight: 40, height: 80 });
  });

  it("is offered to renderers by the layout, whatever changes heights", () => {
    const timeline = createSized();
    expect(timeline.canResizeTrack("a")).toBe(true);
    timeline.resizeTrack("a", 90);
    expect(timeline.getState().trackHeights).toEqual({ a: 90 });

    timeline.setOptions((options) => ({ ...options, defaultTrackSizing: { resizable: false } }));
    expect(timeline.canResizeTrack("a")).toBe(false);
    timeline.resizeTrack("a", 10);
    expect(getHeight(timeline, "a")).toBe(90);

    const without = createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks(TREE),
      items: [],
    });
    expect(without.canResizeTrack("a")).toBe(false);
  });

  it("is kept while data is refreshed, and forgets removed tracks", () => {
    const timeline = createSized();
    timeline.setTrackHeight("a", 80);
    timeline.setTrackHeight("other", 90);
    timeline.setOptions((options) => ({
      ...options,
      tracks: toTracks({ a: undefined }),
      items: [],
    }));

    expect(timeline.getState().trackHeights).toEqual({ a: 80 });
  });
});
