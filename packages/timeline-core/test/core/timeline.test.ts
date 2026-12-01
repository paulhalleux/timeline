import type { StandardSchemaV1 } from "@standard-schema/spec";
import { describe, expect, it, vi } from "vitest";

import {
  createTimeline,
  defineModel,
  defineTimelineFeature,
  featureOptions,
  intervalsFeature,
  itemType,
  type TimelineCore,
  TimelineDataError,
  TimelineDefinitionError,
  timelineFeatures,
  type TimelineItem,
  type TimelineTrack,
  TimelineUsageError,
  tracksFeature,
  trackType,
  watch,
} from "../../src/index.ts";

const track = (id: string, label = id) => ({ id, type: "track", data: { label } }) as const;
const item = (id: string, start: number, end?: number, trackId = "a") =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;

const records = { tracks: tracksFeature, intervals: intervalsFeature };

interface PickedState {
  readonly picked: string | null;
  readonly count: number;
}

const pickedFeature = defineTimelineFeature({
  name: "picked",
  state: {
    picked: {
      initial: (): PickedState["picked"] => null,
      scope: "session",
      reconcile: (id, { current }) => (id !== null && !current.itemsById.has(id) ? null : id),
    },
    count: {
      initial: (): number => 0,
      scope: "view",
      check: (count) => (count < 0 ? "It is negative." : undefined),
    },
  },
  createTimeline: (timeline) => ({
    pick: (id: string | null) => timeline.setState("picked", id),
    add: (amount: number) => timeline.setState("count", (count) => count + amount),
  }),
});

const createPicked = (options: { readonly picked?: string | null } = {}) => {
  const onPickedChange = vi.fn();
  const timeline = createTimeline({
    features: timelineFeatures({ ...records, picked: pickedFeature }),
    tracks: [track("a")],
    items: [item("i", 0, 1)],
    onPickedChange,
    ...(options.picked === undefined ? {} : { state: { picked: options.picked } }),
  });

  return { timeline, onPickedChange };
};

describe("createTimeline", () => {
  it("reads records by id and by track", () => {
    const timeline = createTimeline({
      features: records,
      tracks: [track("a"), track("b")],
      items: [item("x", 0, 1), item("y", 2), item("z", 0, 1, "b")],
    });

    expect(timeline.getTrackItems("a").map(({ id }) => id)).toEqual(["x", "y"]);
    expect(timeline.getTrackItems("missing")).toEqual([]);
    expect(timeline.getExtent(item("y", 2))).toEqual({ kind: "open", start: 2 });
    expect(timeline.getTimeAdapter().unit).toBe("number");
  });

  it.each([
    ["DUPLICATE_ID", [track("a"), track("a")], []],
    ["DUPLICATE_ID", [track("a")], [item("x", 0, 1), item("x", 2, 3)]],
    ["UNKNOWN_TRACK", [track("a")], [item("x", 0, 1, "b")]],
    ["INVALID_EXTENT", [track("a")], [item("x", 1, 0)]],
    ["INVALID_EXTENT", [track("a")], [item("x", NaN, 0)]],
  ])("refuses records with %s", (code, tracks, items) => {
    expect(() => createTimeline({ features: records, tracks, items })).toThrow(
      expect.objectContaining({ diagnostics: [expect.objectContaining({ code })] }),
    );
  });

  it("refuses records of types no feature declares", () => {
    expect(() =>
      createTimeline({
        features: { tracks: tracksFeature },
        tracks: [track("a")],
        // @ts-expect-error -- No feature declares intervals.
        items: [item("x", 0, 1)],
      }),
    ).toThrow(TimelineDataError);
  });

  it("refuses payloads their schema refuses", () => {
    const schema: StandardSchemaV1<unknown, { readonly rows: number }> = {
      "~standard": {
        version: 1,
        vendor: "test",
        validate: () => ({ issues: [{ message: "No rows." }] }),
      },
    };
    const feature = defineTimelineFeature({
      name: "rows",
      trackTypes: { rows: trackType({ schema }) },
    });

    expect(() =>
      createTimeline({
        features: { feature },
        tracks: [{ id: "a", type: "rows", data: { rows: 0 } }],
        items: [],
      }),
    ).toThrow("No rows.");
  });
});

describe("features", () => {
  const named = (name: string) => defineTimelineFeature({ name });

  it.each([
    ["listed twice", { one: pickedFeature, two: pickedFeature }, "is listed twice"],
    ["of the same name", { one: named("x"), two: named("x") }, 'Two features are named "x"'],
    [
      "whose dependency is missing",
      { one: defineTimelineFeature({ name: "x", dependencies: [pickedFeature] }) },
      'depends on feature "picked", which must be listed before it: it is not listed',
    ],
    [
      "listed before their dependency",
      {
        one: defineTimelineFeature({ name: "x", dependencies: [pickedFeature] }),
        picked: pickedFeature,
      },
      "it is listed after",
    ],
    [
      "adding the same member",
      {
        one: defineTimelineFeature({ name: "x", createTimeline: () => ({ go: () => 1 }) }),
        two: defineTimelineFeature({ name: "y", createTimeline: () => ({ go: () => 2 }) }),
      },
      'Feature "y" adds "go"',
    ],
    [
      "replacing a member of the kernel",
      { one: defineTimelineFeature({ name: "x", createTimeline: () => ({ batch: () => 1 }) }) },
      'Feature "x" adds "batch"',
    ],
    [
      "keeping the same state",
      {
        one: pickedFeature,
        two: defineTimelineFeature({
          name: "x",
          state: { picked: { initial: () => 1, scope: "view" } },
        }),
      },
      'both keep state under "picked"',
    ],
    [
      "declaring the same type",
      {
        one: tracksFeature,
        two: defineTimelineFeature({ name: "x", trackTypes: { track: trackType() } }),
      },
      'both declare the track type "track"',
    ],
  ])("refuses features %s", (_, features, message) => {
    const create = () => createTimeline({ features, tracks: [], items: [] });

    expect(create).toThrow(TimelineDefinitionError);
    expect(create).toThrow(message);
  });

  it("releases what was installed when a feature fails to be", () => {
    const calls: string[] = [];
    const held = (name: string) =>
      defineTimelineFeature({
        name,
        createTimeline: (_, { onDispose }) => {
          onDispose(() => calls.push(name));

          return {};
        },
      });
    const failing = defineTimelineFeature({
      name: "failing",
      createTimeline: () => {
        throw new Error("No.");
      },
    });

    expect(() =>
      createTimeline({
        features: { one: held("one"), two: held("two"), failing },
        tracks: [],
        items: [],
      }),
    ).toThrow("No.");
    expect(calls).toEqual(["two", "one"]);
  });

  it("tells which are listed", () => {
    const { timeline } = createPicked();

    expect(timeline.hasFeature(pickedFeature)).toBe(true);
    expect(timeline.hasFeature(named("other"))).toBe(false);
  });
});

describe("contributions", () => {
  interface ToolsOptions {
    readonly tools?: readonly string[];
    readonly handlers?: Readonly<Record<string, string>>;
    readonly limit?: number;
  }

  const toolsFeature = defineTimelineFeature({
    name: "tools",
    options: featureOptions<ToolsOptions>(),
    createTimeline: (timeline) => ({
      getTools: () => timeline.getOption("tools") ?? [],
      getHandlers: () => timeline.getOption("handlers") ?? {},
    }),
  });

  it("append lists and extend maps, after what the application gives", () => {
    const extra = defineTimelineFeature({
      name: "extra",
      dependencies: [toolsFeature],
      contributions: { tools: ["saw"], handlers: { cut: "saw" } },
    });
    const timeline = createTimeline({
      features: { tools: toolsFeature, extra },
      tracks: [],
      items: [],
      tools: ["hammer"],
      handlers: { hit: "hammer" },
    });

    expect(timeline.getTools()).toEqual(["hammer", "saw"]);
    expect(timeline.getHandlers()).toEqual({ hit: "hammer", cut: "saw" });
  });

  it("can depend on options and on what later features contribute", () => {
    const counter = defineTimelineFeature({
      name: "counter",
      dependencies: [toolsFeature],
      options: featureOptions<{ readonly names?: readonly string[] }>(),
      contributeOptions: ({ names }) => ({ tools: names ?? [] }),
    });
    const naming = defineTimelineFeature({
      name: "naming",
      dependencies: [counter],
      contributions: { names: ["drill"] },
    });
    const timeline = createTimeline({
      features: { tools: toolsFeature, counter, naming },
      tracks: [],
      items: [],
    });

    expect(timeline.getTools()).toEqual(["drill"]);
  });

  it("are refused when a map already has their key", () => {
    const extra = defineTimelineFeature({
      name: "extra",
      dependencies: [toolsFeature],
      contributions: { handlers: { hit: "saw" } },
    });

    expect(() =>
      createTimeline({
        features: { tools: toolsFeature, extra },
        tracks: [],
        items: [],
        handlers: { hit: "hammer" },
      }),
    ).toThrow('Feature "extra" contributes "hit" to option "handlers", which already has it.');
  });

  it("are refused when they are neither lists nor maps", () => {
    const extra = defineTimelineFeature({
      name: "extra",
      dependencies: [toolsFeature],
      contributions: { limit: 3 },
    });

    expect(() =>
      createTimeline({ features: { tools: toolsFeature, extra }, tracks: [], items: [] }),
    ).toThrow("only lists and maps can be contributed");
  });

  it("stay the same while what they hold does", () => {
    const extra = defineTimelineFeature({
      name: "extra",
      dependencies: [toolsFeature],
      contributeOptions: () => ({ tools: ["saw"] }),
    });
    const timeline = createTimeline({
      features: { tools: toolsFeature, extra },
      tracks: [],
      items: [],
    });
    const before = timeline.getTools();
    timeline.setOptions((options) => ({ ...options, limit: 4 }));

    expect(timeline.getTools()).toBe(before);
  });
});

describe("definitions", () => {
  it("take members from the application, over those of the feature declaring the type", () => {
    const spy = vi.fn();
    const feature = defineTimelineFeature({
      name: "reader",
      createTimeline: (timeline) => {
        spy(timeline.getOption("itemTypes")["interval"]);

        return {};
      },
    });
    const itemTypes = { interval: { color: "red" } };
    // Variables are not checked for members no feature reads.
    createTimeline({ features: { ...records, feature }, tracks: [], items: [], itemTypes });

    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ color: "red" }));
  });

  it.each<readonly [Readonly<Record<string, object>>, string]>([
    [{ interval: { getExtent: () => ({ kind: "point", time: 0 }) } }, "belongs to the feature"],
    [{ other: {} }, 'No feature declares the item type "other"'],
  ])("refuse %o", (itemTypes, message) => {
    expect(() => createTimeline({ features: records, tracks: [], items: [], itemTypes })).toThrow(
      message,
    );
  });
});

describe("state", () => {
  it("is kept by the timeline, and its changes told", () => {
    const { timeline, onPickedChange } = createPicked();
    timeline.pick("i");

    expect(timeline.getState().picked).toBe("i");
    expect(onPickedChange.mock.calls).toEqual([["i"]]);
  });

  it("is told of once when it does not change", () => {
    const { timeline, onPickedChange } = createPicked();
    const listener = vi.fn();
    timeline.subscribe(listener);
    timeline.pick(null);

    expect(onPickedChange).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("is only proposed when the application owns it", () => {
    const { timeline, onPickedChange } = createPicked({ picked: null });
    timeline.pick("i");

    expect(onPickedChange.mock.calls).toEqual([["i"]]);
    expect(timeline.getFeatureState("picked")).toBeNull();

    timeline.setOptions((options) => ({ ...options, state: { picked: "i" } }));
    expect(timeline.getFeatureState("picked")).toBe("i");
  });

  it("cannot change owner", () => {
    const { timeline } = createPicked();
    const { timeline: owned } = createPicked({ picked: null });

    expect(() =>
      timeline.setOptions((options) => ({ ...options, state: { picked: "i" } })),
    ).toThrow(TimelineUsageError);
    expect(() => owned.setOptions((options) => ({ ...options, state: {} }))).toThrow(
      TimelineUsageError,
    );
  });

  it("is refused when it is invalid, whoever gives it", () => {
    const { timeline } = createPicked();

    expect(() => timeline.add(-1)).toThrow("It is negative.");
    expect(timeline.getState().count).toBe(0);
    expect(() =>
      createTimeline({
        features: { picked: pickedFeature },
        tracks: [],
        items: [],
        initialState: { count: -1 },
      }),
    ).toThrow("It is negative.");
  });

  it("is reconciled with the content, in the same change", () => {
    const { timeline, onPickedChange } = createPicked();
    timeline.pick("i");
    const seen: unknown[] = [];
    timeline.subscribe(() => seen.push([timeline.getItems().length, timeline.getState().picked]));
    timeline.setOptions((options) => ({ ...options, items: [] }));

    expect(seen).toEqual([[0, null]]);
    expect(onPickedChange.mock.lastCall).toEqual([null]);
  });

  it("is proposed to its owner when it is reconciled", () => {
    const { timeline, onPickedChange } = createPicked({ picked: "i" });
    timeline.setOptions((options) => ({ ...options, items: [] }));

    expect(onPickedChange.mock.calls).toEqual([[null]]);
    expect(timeline.getState().picked).toBe("i");
  });
});

describe("setOptions", () => {
  it("keeps the identity of records that hold the same", () => {
    const { timeline } = createPicked();
    const [before] = timeline.getItems();
    const list = timeline.getTrackItems("a");
    timeline.setOptions((options) => ({
      ...options,
      items: options.items.map((record) => ({ ...record })),
    }));

    expect(timeline.getItems()[0]).toBe(before);
    expect(timeline.getTrackItems("a")).toBe(list);
  });

  it("changes nothing when something is refused", () => {
    const { timeline } = createPicked();
    timeline.pick("i");
    const listener = vi.fn();
    timeline.subscribe(listener);

    expect(() =>
      timeline.setOptions((options) => ({
        ...options,
        tracks: [track("b")],
        items: [item("x", 0)],
      })),
    ).toThrow(TimelineDataError);
    expect(timeline.getTrack("a")).toBeDefined();
    expect(timeline.getState().picked).toBe("i");
    expect(listener).not.toHaveBeenCalled();
  });

  it("refuses other features", () => {
    const { timeline } = createPicked();
    const features = { ...records };

    expect(() => timeline.setOptions((options) => ({ ...options, features }))).toThrow(
      TimelineUsageError,
    );
  });
});

describe("batch", () => {
  it("makes several changes one, building on each other", () => {
    const { timeline, onPickedChange } = createPicked();
    const listener = vi.fn();
    timeline.subscribe(listener);
    const result = timeline.batch(() => {
      timeline.add(1);
      timeline.add(1);
      timeline.pick("i");

      return timeline.getState().count;
    });

    expect(result).toBe(2);
    expect(listener).toHaveBeenCalledOnce();
    expect(onPickedChange).toHaveBeenCalledOnce();
  });

  it("builds on proposals", () => {
    const onCountChange = vi.fn();
    const timeline = createTimeline({
      features: { picked: pickedFeature },
      tracks: [],
      items: [],
      state: { count: 1 },
      onCountChange,
    });
    timeline.batch(() => {
      timeline.add(1);
      timeline.add(1);
    });

    expect(onCountChange.mock.calls).toEqual([[3]]);
    expect(timeline.getState().count).toBe(1);
  });

  it("keeps nothing when it throws", () => {
    const { timeline, onPickedChange } = createPicked();

    expect(() =>
      timeline.batch(() => {
        timeline.pick("i");
        throw new Error("Stop.");
      }),
    ).toThrow("Stop.");
    expect(timeline.getState().picked).toBeNull();
    expect(onPickedChange).not.toHaveBeenCalled();
    timeline.pick("i");
    expect(timeline.getState().picked).toBe("i");
  });
});

describe("subscribe", () => {
  it("hears of every change, even those a listener makes", () => {
    const { timeline } = createPicked();
    const seen: number[] = [];
    timeline.subscribe(() => {
      const { count } = timeline.getState();
      seen.push(count);
      if (count % 2 === 1) timeline.add(1);
    });
    timeline.add(1);
    timeline.add(1);
    timeline.add(2);

    expect(seen).toEqual([1, 2, 3, 4, 6]);
  });

  it("tells the other listeners when one throws, and rethrows it later", () => {
    const { timeline } = createPicked();
    const listener = vi.fn();
    const later = vi.fn<(callback: () => void) => void>();
    vi.stubGlobal("queueMicrotask", later);
    timeline.subscribe(() => {
      throw new Error("Stop.");
    });
    timeline.subscribe(listener);
    timeline.add(1);
    vi.unstubAllGlobals();

    expect(listener).toHaveBeenCalledOnce();
    expect(later.mock.lastCall?.[0]).toThrow("Stop.");
  });
});

describe("watch", () => {
  it("hears of a value when it changes, and of nothing else", () => {
    const { timeline } = createPicked();
    const listener = vi.fn();
    const stop = watch(timeline, () => timeline.getFeatureState("count"), listener);
    timeline.pick("i");
    timeline.add(1);
    timeline.add(0);
    expect(listener.mock.calls).toEqual([[1]]);

    stop();
    timeline.add(1);
    expect(listener).toHaveBeenCalledOnce();
  });
});

describe("defineModel", () => {
  it("computes again only when what it read changes, for each timeline apart", () => {
    const compute = vi.fn((timeline: TimelineCore) => timeline.getItems().length);
    const getCount = defineModel(compute);
    const { timeline } = createPicked();
    const { timeline: other } = createPicked();

    expect([getCount(timeline), getCount(timeline), getCount(other)]).toEqual([1, 1, 1]);
    timeline.add(1);
    getCount(timeline);
    expect(compute).toHaveBeenCalledTimes(2);

    timeline.setOptions((options) => ({ ...options, items: [] }));
    expect([getCount(timeline), getCount(other)]).toEqual([0, 1]);
    expect(compute).toHaveBeenCalledTimes(3);
  });
});

describe("getOption", () => {
  it("leaves what read an option alone when another changes, even one that is not given", () => {
    const optionsFeature = defineTimelineFeature({
      name: "options",
      options: featureOptions<{ readonly left?: string; readonly right?: string }>(),
      createTimeline: (timeline) => ({ readLeft: () => getLeft(timeline) }),
    });
    const compute = vi.fn(
      (timeline: TimelineCore<TimelineTrack, TimelineItem, object, { readonly left?: string }>) =>
        timeline.getOption("left"),
    );
    const getLeft = defineModel(compute);
    const timeline = createTimeline({
      features: { options: optionsFeature },
      tracks: [],
      items: [],
    });
    timeline.readLeft();
    timeline.setOptions((options) => ({ ...options, right: "b" }));
    timeline.readLeft();
    expect(compute).toHaveBeenCalledOnce();

    timeline.setOptions((options) => ({ ...options, left: "a" }));
    expect(timeline.readLeft()).toBe("a");
  });
});

describe("lifecycle", () => {
  const createClock = () => {
    const calls: string[] = [];
    const clock = defineTimelineFeature({
      name: "clock",
      createTimeline: (_, { onActivate, onDispose }) => {
        onActivate(() => {
          calls.push("start");

          return () => calls.push("stop");
        });
        onDispose(() => calls.push("dispose"));

        return {};
      },
    });
    const timeline = createTimeline({ features: { clock }, tracks: [], items: [] });

    return { timeline, calls };
  };

  it("starts effects when activated, and stops them when every activation is undone", () => {
    const { timeline, calls } = createClock();
    expect(calls).toEqual([]);

    const first = timeline.activate();
    const second = timeline.activate();
    first();
    first();
    expect(calls).toEqual(["start"]);

    second();
    timeline.activate();
    expect(calls).toEqual(["start", "stop", "start"]);
  });

  it("stops effects before releasing the rest when disposed, once", () => {
    const { timeline, calls } = createClock();
    timeline.activate();
    timeline.dispose();
    timeline.dispose();

    expect(calls).toEqual(["start", "stop", "dispose"]);
    expect(timeline.isDisposed()).toBe(true);
    expect(() => timeline.batch(() => 1)).toThrow(TimelineUsageError);
  });

  it("gives independent timelines", () => {
    const { timeline } = createPicked();
    const { timeline: other } = createPicked();
    timeline.pick("i");

    expect(other.getState().picked).toBeNull();
  });
});

describe("itemType", () => {
  it("has its extent asked once while the record stays the same", () => {
    const getExtent = vi.fn(() => ({ kind: "point", time: 0 }) as const);
    const feature = defineTimelineFeature({ name: "x", itemTypes: { x: itemType({ getExtent }) } });
    const timeline = createTimeline({
      features: { tracks: tracksFeature, feature },
      tracks: [track("a")],
      items: [{ id: "i", type: "x", trackId: "a", data: undefined }],
    });
    timeline.getItems().forEach((record) => timeline.getExtent(record));

    expect(getExtent).toHaveBeenCalledOnce();
  });
});
