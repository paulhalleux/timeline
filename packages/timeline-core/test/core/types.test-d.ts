import { describe, expectTypeOf, it } from "vitest";

import {
  createTimeline,
  defineTimelineFeature,
  featureOptions,
  featureType,
  itemType,
  type RecordSlots,
  standardTimelineFeatures,
  type TimelineCore,
  timelineFeatures,
  type TimelineItem,
  type TimelineItemOf,
  type TimelineTrack,
  trackType,
} from "../../src/index.ts";

interface ScoringOptions extends RecordSlots {
  getScore?(item: this["~item"]): number;
  readonly scorers?: Readonly<Record<string, { score(item: TimelineItem): number }>>;
}
interface ScoringItemDefinition extends RecordSlots {
  getWeight?(item: this["~item"]): number;
}
interface ScoringApi extends RecordSlots {
  getBest(): this["~item"] | undefined;
}

const scoringFeature = defineTimelineFeature({
  name: "scoring",
  options: featureOptions<ScoringOptions>(),
  itemDefinition: featureType<ScoringItemDefinition>(),
  state: { best: { initial: (): string | null => null, scope: "session" } },
  createTimeline: (timeline): ScoringApi => {
    expectTypeOf(timeline.getFeatureState("best")).toEqualTypeOf<string | null>();
    // @ts-expect-error -- Not a key of this feature's state.
    timeline.getFeatureState("range");
    // @ts-expect-error -- Not a member of a dependency.
    timeline.getRange();

    return { getBest: () => timeline.getItems()[0] };
  },
});

const rankingFeature = defineTimelineFeature({
  name: "ranking",
  dependencies: [scoringFeature],
  contributions: { scorers: { length: { score: ({ id }) => id.length } } },
  createTimeline: (timeline) => ({
    getBestId: (): string | undefined => timeline.getBest()?.id,
  }),
});

const recordingsFeature = defineTimelineFeature({
  name: "recordings",
  dependencies: [scoringFeature],
  trackTypes: { recorder: trackType<{ readonly channels: number }>() },
  itemTypes: {
    recording: itemType<{ readonly startedAt: number }, ScoringItemDefinition>({
      getExtent: ({ data }) => ({ kind: "open", start: data.startedAt }),
      getWeight: ({ data }) => data.startedAt,
    }),
    note: itemType<{ readonly at: number; readonly text: string }>({
      getExtent: ({ data }) => ({ kind: "point", time: data.at }),
    }),
  },
});

type Recorder = TimelineTrack<"recorder", { readonly channels: number }>;
type Recording = TimelineItem<"recording", { readonly startedAt: number }>;
type Note = TimelineItem<"note", { readonly at: number; readonly text: string }>;

const features = timelineFeatures({
  scoring: scoringFeature,
  ranking: rankingFeature,
  recordings: recordingsFeature,
});

const create = () =>
  createTimeline({
    features,
    tracks: [{ id: "r", type: "recorder", data: { channels: 2 } }],
    items: [{ id: "i", type: "recording", trackId: "r", data: { startedAt: 0 } }],
    itemTypes: { note: { getWeight: ({ data }) => data.text.length } },
    getScore: (item) => {
      expectTypeOf(item).toEqualTypeOf<Recording | Note>();

      return 1;
    },
    state: { best: "i" },
    onBestChange: (value) => {
      expectTypeOf(value).toEqualTypeOf<string | null>();
    },
  });

/** Takes code that is only compiled. */
const compiles: (code: () => void) => void = () => undefined;

describe("createTimeline", () => {
  it("infers records, state and members from the features listed", () => {
    const timeline = create();

    expectTypeOf(timeline.getTracks()).toEqualTypeOf<readonly Recorder[]>();
    expectTypeOf(timeline.getBest()).toEqualTypeOf<Recording | Note | undefined>();
    expectTypeOf(timeline.getBestId()).toEqualTypeOf<string | undefined>();
    expectTypeOf(timeline.getFeatureState("best")).toEqualTypeOf<string | null>();
    expectTypeOf<TimelineItemOf<typeof timeline>>().toEqualTypeOf<Recording | Note>();

    const item = timeline.getItem("i");
    if (item?.type === "note") expectTypeOf(item.data.text).toEqualTypeOf<string>();
  });

  it("gives a timeline that fits wherever any timeline is expected", () => {
    expectTypeOf(create()).toExtend<TimelineCore>();
    expectTypeOf(create()).toExtend<
      TimelineCore<TimelineTrack, TimelineItem, { readonly best: string | null }>
    >();
  });

  it("lets application records through callbacks of the standard features", () => {
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), ...features }),
      tracks: [{ id: "a", type: "track", data: { label: "A" } }],
      items: [],
      getTrackParent: (track) => (track.type === "track" ? track.data.parentId : undefined),
      getTrackLayout: (track) => ({ height: track.type === "recorder" ? track.data.channels : 1 }),
      trackTypes: { recorder: { layout: { overlap: { mode: "overlay" } } } },
      initialState: { expanded: { a: true } },
      onSelectionChange: ({ items }) => {
        expectTypeOf(items).toEqualTypeOf<readonly string[]>();
      },
    });

    timeline.zoomTo({ start: 0, end: 1 });
    expectTypeOf(timeline.getBestId()).toEqualTypeOf<string | undefined>();
  });

  it("refuses what no feature listed provides", () => {
    // @ts-expect-error -- The feature of splitItem is not listed.
    expectTypeOf(create()).toHaveProperty("splitItem");
    compiles(() =>
      createTimeline({
        features,
        // @ts-expect-error -- Not a track type.
        tracks: [{ id: "r", type: "video", data: { channels: 1 } }],
        items: [],
      }),
    );
    compiles(() =>
      createTimeline({
        features,
        tracks: [],
        // @ts-expect-error -- The payload of another type.
        items: [{ id: "i", type: "note", trackId: "r", data: { startedAt: 1 } }],
      }),
    );
    compiles(() =>
      createTimeline({
        features,
        tracks: [],
        items: [],
        // @ts-expect-error -- No feature reads this from definitions.
        itemTypes: { note: { color: "red" } },
      }),
    );
    compiles(() =>
      createTimeline({
        features,
        tracks: [],
        items: [],
        // @ts-expect-error -- No feature reads this option.
        getTrackParent: () => undefined,
      }),
    );
    compiles(() =>
      createTimeline({
        features,
        tracks: [],
        items: [],
        // @ts-expect-error -- No feature keeps this state.
        initialState: { range: { start: 0, end: 1 } },
      }),
    );
  });
});

describe("defineTimelineFeature", () => {
  it("refuses contributions to what is no option of a dependency", () => {
    defineTimelineFeature({
      name: "wrong",
      dependencies: [scoringFeature],
      // @ts-expect-error -- Scorers are by id.
      contributions: { scorers: [{ score: () => 1 }] },
    });
    defineTimelineFeature({
      name: "wrong",
      // @ts-expect-error -- The feature reading it is no dependency.
      contributions: { scorers: {} },
    });
  });
});

describe("itemType", () => {
  it("refuses members that are not declared", () => {
    itemType<{ readonly at: number }>({
      getExtent: ({ data }) => ({ kind: "point", time: data.at }),
      // @ts-expect-error -- ScoringItemDefinition is not given.
      getWeight: () => 1,
    });
  });
});
