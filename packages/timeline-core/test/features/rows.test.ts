import { describe, expect, it, vi } from "vitest";

import {
  CONTENT_CODES,
  contentFeature,
  createTimeline,
  defineTimelineFeature,
  getVisibleTracks,
  HIERARCHY_CODES,
  type HorizonSource,
  type ItemRule,
  type ItemSource,
  layoutFeature,
  standardTimelineFeatures,
  timelineFeatures,
  type TrackOrder,
  type TrackRule,
  type TrackSource,
  visibilityFeature,
} from "../../src/index.ts";

const toTracks = (parents: Readonly<Record<string, string | undefined>>) =>
  Object.entries(parents).map(
    ([id, parentId]) => ({ id, type: "track", data: { label: id, parentId } }) as const,
  );
const interval = (id: string, trackId: string, start = 0, end?: number) =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;

const TREE = { root: undefined, child: "root", leaf: "child", other: undefined, late: "root" };

const createTree = (parents: Readonly<Record<string, string | undefined>> = TREE) =>
  createTimeline({
    features: standardTimelineFeatures(),
    tracks: toTracks(parents),
    items: [],
    getTrackParent: (track) => track.data.parentId,
  });

const getIds = (timeline: ReturnType<typeof createTree>) =>
  timeline.getVisibleTracks().map(({ id }) => id);

describe("contentFeature", () => {
  const create = (
    sources: {
      readonly trackSources?: Readonly<Record<string, TrackSource>>;
      readonly itemSources?: Readonly<Record<string, ItemSource>>;
      readonly horizonSources?: Readonly<Record<string, HorizonSource>>;
    },
    openEnd?: number,
  ) =>
    createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        computed: defineTimelineFeature({
          name: "computed",
          dependencies: [contentFeature],
          contributions: sources,
        }),
      }),
      tracks: toTracks({ a: undefined }),
      items: [interval("x", "a", 0, 10)],
      openEnd,
    });

  it("presents computed records as any other: laid out, selected, focused, fit", () => {
    const trackSource: TrackSource = { getTracks: () => toTracks({ group: undefined }) };
    const itemSource: ItemSource = { getItems: () => [interval("sum", "group", 0, 100)] };
    const timeline = create({ trackSources: { g: trackSource }, itemSources: { s: itemSource } });

    expect(timeline.getTrackRow("group")?.items.map(({ id }) => id)).toEqual(["sum"]);
    expect(timeline.getContentExtent()).toEqual({ start: 0, end: 100 });
    timeline.selectItem("sum");
    expect(timeline.isItemSelected("sum")).toBe(true);
    timeline.setFocused({ kind: "track", id: "group" });
    expect(timeline.moveFocus("next")).toEqual({ kind: "item", id: "sum" });
    expect(timeline.getItem("sum")).toBeUndefined();
    expect(timeline.getContentModel().sources.get("sum")).toBe("s");
  });

  it("computes again only when what a source read changes", () => {
    const getItems = vi.fn<ItemSource["getItems"]>((timeline) => [
      interval(`count:${timeline.getTracks().length}`, "a", 0, 1),
    ]);
    const timeline = create({ itemSources: { s: { getItems } } });
    timeline.getContentModel();
    timeline.panBy(5);
    timeline.selectItem("x");
    timeline.getContentModel();
    expect(getItems).toHaveBeenCalledOnce();

    timeline.setOptions((options) => ({
      ...options,
      tracks: toTracks({ a: undefined, b: undefined }),
    }));
    expect(timeline.getContentModel().itemsById.has("count:2")).toBe(true);
  });

  it("reports records it cannot present", () => {
    const itemSource: ItemSource = {
      getItems: () => [interval("x", "a"), interval("lost", "nowhere")],
    };
    const model = create({ itemSources: { s: itemSource } }).getContentModel();

    expect(model.diagnostics.map(({ code }) => code)).toEqual([
      CONTENT_CODES.DUPLICATE_SOURCE_ID,
      CONTENT_CODES.UNKNOWN_SOURCE_TRACK,
    ]);
    expect(model.items.map(({ id }) => id)).toEqual(["x"]);
  });

  it("asks contributed horizons first", () => {
    const horizon: HorizonSource = { getOpenEnd: ({ id }) => (id === "live" ? 70 : undefined) };
    const itemSource: ItemSource = {
      getItems: () => [interval("live", "a", 5), interval("other", "a", 5)],
    };
    const timeline = create({ horizonSources: { h: horizon }, itemSources: { s: itemSource } }, 50);

    expect(timeline.getResolvedExtent("live")?.end).toBe(70);
    expect(timeline.getResolvedExtent("other")?.end).toBe(50);
  });
});

describe("visibilityFeature", () => {
  it("orders and hides tracks and items as contributed rules say, for every consumer", () => {
    const reversed: TrackOrder = { arrange: (tracks) => tracks.toReversed() };
    const hideB: TrackRule = { isVisible: ({ id }) => id !== "b", getStandIn: () => "a" };
    const short: ItemRule = {
      isVisible: (item, timeline) => timeline.getExtent(item).kind === "interval",
    };
    const filters = defineTimelineFeature({
      name: "filters",
      dependencies: [visibilityFeature],
      contributions: {
        trackOrders: { reversed },
        trackRules: { hideB },
        itemRules: { short },
      },
    });
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), filters }),
      tracks: toTracks({ a: undefined, b: undefined, c: undefined }),
      items: [interval("x", "a", 0, 1), interval("open", "a", 0), interval("y", "b", 0, 1)],
    });

    expect(timeline.getLayoutModel().rows.map(({ track }) => track.id)).toEqual(["c", "a"]);
    expect(timeline.getVisibleItems("a").map(({ id }) => id)).toEqual(["x"]);
    expect(timeline.getVisibleTrack("b")).toBe("a");
  });

  it("finds no stand-in among tracks standing in for each other", () => {
    const swap: TrackRule = {
      isVisible: () => false,
      getStandIn: ({ id }) => (id === "a" ? "b" : "a"),
    };
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        swap: defineTimelineFeature({
          name: "swap",
          dependencies: [visibilityFeature],
          contributions: { trackRules: { swap } },
        }),
      }),
      tracks: toTracks({ a: undefined, b: undefined }),
      items: [],
    });

    expect(timeline.getVisibleTrack("a")).toBeUndefined();
  });

  it("can be read from a timeline without it", () => {
    const { tracks, content } = standardTimelineFeatures();
    const timeline = createTimeline({
      features: { tracks, content },
      tracks: toTracks({ a: undefined }),
      items: [],
    });

    expect(getVisibleTracks(timeline).map(({ id }) => id)).toEqual(["a"]);
  });
});

describe("hierarchyFeature", () => {
  it("shows tracks after the one they are nested in, siblings in order", () => {
    const timeline = createTree();

    expect(getIds(timeline)).toEqual(["root", "child", "leaf", "late", "other"]);
    expect(timeline.getTrackDepth("leaf")).toBe(2);
    expect(timeline.getTrackAncestorIds("leaf")).toEqual(["child", "root"]);
    expect(timeline.getTrackChildIds("root")).toEqual(["child", "late"]);
  });

  it("reports unknown parents and cycles, and shows their tracks as roots", () => {
    const timeline = createTree({
      lost: "nowhere",
      a: "b",
      b: "c",
      c: "a",
      self: "self",
      under: "a",
    });
    const { diagnostics, parents } = timeline.getHierarchy();

    expect(diagnostics.map(({ code, track }) => [code, track])).toEqual([
      [HIERARCHY_CODES.UNKNOWN_PARENT, "lost"],
      [HIERARCHY_CODES.PARENT_CYCLE, "a"],
      [HIERARCHY_CODES.PARENT_CYCLE, "b"],
      [HIERARCHY_CODES.PARENT_CYCLE, "c"],
      [HIERARCHY_CODES.PARENT_CYCLE, "self"],
    ]);
    expect([...parents]).toEqual([["under", "a"]]);
    expect(getIds(timeline)).toEqual(["lost", "a", "under", "b", "c", "self"]);
  });

  it("is the same when a callback given anew says the same", () => {
    const timeline = createTree();
    const before = timeline.getHierarchy();
    timeline.setOptions((options) => ({
      ...options,
      getTrackParent: (track) => track.data.parentId,
    }));

    expect(timeline.getHierarchy()).toBe(before);
  });
});

describe("expansionFeature", () => {
  it("hides what collapsed tracks hold, keeping what is collapsed in them", () => {
    const timeline = createTree();
    timeline.collapseTrack("child");
    timeline.collapseTrack("root");
    expect(getIds(timeline)).toEqual(["root", "other"]);
    expect(timeline.getVisibleTrack("leaf")).toBe("root");

    timeline.expandTrack("root");
    expect(getIds(timeline)).toEqual(["root", "child", "late", "other"]);
    expect(timeline.getVisibleTrack("leaf")).toBe("child");
  });

  it("expands what hides a track", () => {
    const timeline = createTree();
    timeline.collapseAll();
    timeline.expandTo("leaf");

    expect(getIds(timeline)).toContain("leaf");
  });

  it("outlines tracks, for whatever draws them", () => {
    const timeline = createTree();
    expect(timeline.getTrackOutline("child")).toEqual({ level: 1, open: true });
    expect(timeline.getTrackOutline("other")).toEqual({ level: 0, open: undefined });

    timeline.setTrackOpen("root", false);
    expect(timeline.isTrackExpanded("root")).toBe(false);
  });

  it("starts collapsed when asked", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks(TREE),
      items: [],
      getTrackParent: (track) => track.data.parentId,
      defaultExpanded: false,
      initialState: { expanded: { root: true } },
    });

    expect(getIds(timeline)).toEqual(["root", "child", "late", "other"]);
  });

  it("is kept while data is refreshed, and forgets removed tracks", () => {
    const timeline = createTree();
    timeline.collapseTrack("root");
    timeline.collapseTrack("child");
    timeline.setOptions((options) => ({
      ...options,
      tracks: toTracks({ root: undefined, leaf: "root" }),
    }));

    expect(timeline.getState().expanded).toEqual({ root: false });
  });
});

describe("selectionFeature", () => {
  const create = () =>
    createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks(TREE),
      items: [interval("x", "leaf", 0, 1), interval("y", "other", 0, 1)],
      getTrackParent: (track) => track.data.parentId,
    });

  it("selects items and tracks, with what was selected or instead of it", () => {
    const timeline = create();
    timeline.selectItem("x");
    timeline.selectItem("y", { additive: true });
    timeline.selectTrack("root", { additive: true });
    timeline.selectItem("x", { additive: true });
    expect(timeline.getSelection()).toEqual({ tracks: ["root"], items: ["y"] });

    timeline.selectItem("x");
    expect(timeline.getSelection()).toEqual({ tracks: [], items: ["x"] });
  });

  it("keeps what is hidden, with the track shown for it", () => {
    const timeline = create();
    timeline.selectItem("x");
    timeline.collapseTrack("root");

    expect(timeline.isItemSelected("x")).toBe(true);
    expect(timeline.getVisibleTrack(timeline.getItem("x")?.trackId ?? "")).toBe("root");
  });

  it("is kept while data is refreshed, and forgets what is removed", () => {
    const timeline = create();
    timeline.setSelection({ items: ["x", "y"], tracks: ["late"] });
    const before = timeline.getSelection();
    timeline.setOptions((options) => ({ ...options, items: options.items.map((i) => ({ ...i })) }));
    expect(timeline.getSelection()).toBe(before);

    timeline.setOptions((options) => ({
      ...options,
      tracks: toTracks({ other: undefined }),
      items: [interval("y", "other", 0, 1)],
    }));
    expect(timeline.getSelection()).toEqual({ tracks: [], items: ["y"] });
  });

  it("forgets a region whose tracks are all removed", () => {
    const timeline = create();
    timeline.selectRange({ start: 0, end: 1 }, ["late"]);
    timeline.setOptions((options) => ({
      ...options,
      tracks: toTracks({ leaf: undefined, other: undefined }),
    }));

    expect(timeline.getSelection().range).toBeUndefined();
  });

  it("leaves out what does not exist, and refuses empty regions", () => {
    const timeline = create();
    timeline.setSelection({ items: ["x", "nothing"], tracks: ["nowhere"] });
    expect(timeline.getSelection()).toEqual({ tracks: [], items: ["x"] });

    expect(() => timeline.selectRange({ start: 1, end: 1 })).toThrow("is not a finite range");
  });

  it("selects what contributed rules let it", () => {
    const timeline = createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks(TREE),
      items: [interval("x", "leaf", 0, 1)],
      selectionRules: { none: { isSelectable: () => false } },
    });
    timeline.selectItem("x");

    expect(timeline.getSelection().items).toEqual([]);
  });
});

describe("focusFeature", () => {
  const create = () =>
    createTimeline({
      features: standardTimelineFeatures(),
      tracks: toTracks({ a: undefined, b: undefined, c: undefined }),
      items: [
        interval("late", "a", 50, 60),
        interval("under", "a", 10, 90),
        interval("over", "a", 10, 90),
        interval("far", "c", 55, 70),
        interval("near", "c", 11, 12),
      ],
      defaultTrackLayout: { overlap: { mode: "overlay" } },
    });

  it("goes through tracks, then the items of one, covered ones included", () => {
    const timeline = create();
    const moves = (["first", "next", "next", "next", "next", "previous", "out"] as const).map(
      (move) => timeline.moveFocus(move)?.id,
    );

    expect(moves).toEqual(["a", "under", "over", "late", "late", "over", "a"]);
  });

  it("goes to the nearest item of the next track that has some", () => {
    const timeline = create();
    timeline.setFocused({ kind: "item", id: "late" });

    expect(timeline.moveFocus("down")?.id).toBe("far");
    expect(timeline.moveFocus("down")?.id).toBe("far");
    expect(timeline.moveFocus("up")?.id).toBe("late");
  });

  it("is on nothing hidden, and comes back when it is shown", () => {
    const timeline = create();
    timeline.setFocused({ kind: "item", id: "late" });
    timeline.setOptions((options) => ({
      ...options,
      itemRules: { none: { isVisible: () => false } },
    }));
    expect(timeline.getFocused()).toBeUndefined();

    timeline.setOptions((options) => ({ ...options, itemRules: undefined }));
    expect(timeline.getFocused()?.id).toBe("late");
  });

  it("forgets what is removed", () => {
    const timeline = create();
    timeline.setFocused({ kind: "item", id: "late" });
    timeline.setOptions((options) => ({ ...options, items: [] }));

    expect(timeline.getState().focused).toBeNull();
  });
});

describe("layoutFeature", () => {
  it("is needed by what depends on it", () => {
    const feature = defineTimelineFeature({ name: "needs", dependencies: [layoutFeature] });

    expect(() => createTimeline({ features: { feature }, tracks: [], items: [] })).toThrow(
      'Feature "needs" depends on feature "layout"',
    );
  });
});
