import { describe, expect, it } from "vitest";

import {
  aggregationFeatures,
  createTimeline,
  groupingFeature,
  standardTimelineFeatures,
  timelineFeatures,
  type TrackGroup,
  type TrackParentSource,
  defineTimelineFeature,
  hierarchyFeature,
} from "../../src/index.ts";

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...aggregationFeatures(),
  grouping: groupingFeature,
});
const track = (id: string) => ({ id, type: "track", data: { label: id } }) as const;
const tracks = ["a1", "b1", "a2", "c"].map(track);

const getGroup = ({ id }: { readonly id: string }): TrackGroup | undefined => {
  const [letter = ""] = id;

  return letter === "c" ? undefined : { id: letter, label: letter.toUpperCase() };
};

const create = () =>
  createTimeline({
    features,
    tracks,
    items: [{ id: "x", type: "interval", trackId: "a2", data: { start: 0, end: 10 } }],
    contentOwner: "timeline",
    getTrackGroup: getGroup,
    getTrackAggregation: (_track) => ({ mode: "extent" }),
    initialState: {
      range: { start: 0, end: 100 },
      viewportSize: { width: 100, height: 400 },
    },
  });

const getRows = (timeline: ReturnType<typeof create>) =>
  timeline.getVisibleTracks().map(({ id }) => [id, timeline.getTrackOutline(id).level]);

describe("groupingFeature", () => {
  it("puts tracks under those of their groups, which are part of no content", () => {
    const timeline = create();
    timeline.collapseAll();

    expect(getRows(timeline)).toEqual([
      ["c", 0],
      ["group:a", 0],
      ["group:b", 0],
    ]);
    timeline.expandAll();
    expect(getRows(timeline)).toEqual([
      ["c", 0],
      ["group:a", 0],
      ["a1", 1],
      ["a2", 1],
      ["group:b", 0],
      ["b1", 1],
    ]);
    expect(timeline.getTracks().map(({ id }) => id)).toEqual(["a1", "b1", "a2", "c"]);
    expect(
      timeline.getLayoutModel().rows.find((row) => row.track.id === "group:a")?.track,
    ).toMatchObject({
      type: "group",
      data: { id: "a", label: "A", count: 2 },
    });
    expect(timeline.getGroupTrackId("a")).toBe("group:a");
  });

  it("summarizes collapsed groups, knowing nothing of summaries", () => {
    const timeline = create();
    timeline.collapseAll();

    expect(timeline.getTrackRow("group:a")?.items).toHaveLength(1);
    expect(timeline.getTrackRow("group:b")?.items).toHaveLength(0);
  });

  it("follows the records, and lets the application nest tracks otherwise", () => {
    const timeline = create();
    timeline.expandAll();
    timeline.update((draft) => draft.removeTrack("b1"));
    expect(getRows(timeline).map(([id]) => id)).not.toContain("group:b");

    timeline.setOptions((previous) => ({
      ...previous,
      getTrackParent: ({ id }: { readonly id: string }) => (id === "a2" ? "c" : undefined),
    }));
    timeline.expandAll();
    expect(getRows(timeline)).toEqual([
      ["c", 0],
      ["a2", 1],
      ["group:a", 0],
      ["a1", 1],
    ]);
  });
});

describe("trackParents", () => {
  it("nest tracks, in the order features give them", () => {
    const first: TrackParentSource = { getParent: ({ id }) => (id === "b" ? "a" : undefined) };
    const second: TrackParentSource = { getParent: ({ id }) => (id === "a" ? undefined : "root") };
    const nesting = defineTimelineFeature({
      name: "nesting",
      dependencies: [hierarchyFeature],
      contributions: { trackParents: { first, second } },
    });
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), nesting }),
      tracks: ["root", "a", "b", "c"].map(track),
      items: [],
    });

    expect(timeline.getTrackOutline("b").level).toBe(1);
    expect(timeline.getTrackOutline("a").level).toBe(0);
  });
});
