import { describe, expect, it, vi } from "vitest";

import {
  type ContentUpdate,
  createTimeline,
  defineTimelineFeature,
  featureType,
  getChangedItems,
  intervalsFeature,
  itemType,
  MUTATION_CODES,
  refuse,
  standardTimelineFeatures,
  timelineFeatures,
  TimelineUsageError,
  tracksFeature,
} from "../../src/index.ts";

const track = (id: string) => ({ id, type: "track", data: { label: id } }) as const;
const item = (id: string, start: number, end: number, trackId = "a") =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;

const features = timelineFeatures({ tracks: tracksFeature, intervals: intervalsFeature });
const start = {
  features,
  tracks: [track("a"), track("b")],
  items: [item("x", 0, 10), item("y", 20, 30), item("z", 0, 5, "b")],
};

const createOwned = () => {
  const onContentChange = vi.fn<(update: ContentUpdate) => void>();
  const timeline = createTimeline({ ...start, contentOwner: "timeline", onContentChange });

  return { timeline, onContentChange };
};

describe("update", () => {
  it("makes every change or none, and returns what the recipe does", () => {
    const { timeline, onContentChange } = createOwned();
    const result = timeline.update(
      (draft) => {
        draft.addItem(item("new", 5, 6, "b"));
        draft.updateItem("x", { trackId: "b", data: { start: 1, end: 2 } });
        draft.removeItem("y");

        return draft.getItems().length;
      },
      { label: "Edit" },
    );

    expect(result).toMatchObject({ ok: true, value: 3 });
    expect(timeline.getItems().map(({ id, trackId }) => [id, trackId])).toEqual([
      ["x", "b"],
      ["z", "b"],
      ["new", "b"],
    ]);
    expect(onContentChange).toHaveBeenCalledOnce();
    expect(onContentChange.mock.lastCall?.[0]).toMatchObject({
      label: "Edit",
      changes: [{ op: "item.add" }, { op: "item.update" }, { op: "item.remove" }],
    });
    expect(onContentChange.mock.lastCall?.[0].items).toBe(timeline.getItems());
  });

  it("keeps the records it does not change", () => {
    const { timeline } = createOwned();
    const before = timeline.getItem("y");
    const list = timeline.getTrackItems("a");
    timeline.update((draft) => draft.updateItem("z", { data: { start: 1, end: 2 } }));

    expect(timeline.getItem("y")).toBe(before);
    expect(timeline.getTrackItems("a")).toBe(list);
  });

  it("reads its own changes, track by track", () => {
    const { timeline } = createOwned();
    const result = timeline.update((draft) => {
      draft.updateItem("x", { trackId: "b" });
      draft.addItem(item("new", 0, 1, "b"));
      const lists = [draft.getTrackItems("a"), draft.getTrackItems("b")];
      draft.removeItem("z");

      return [...lists, draft.getTrackItems("b")].map((list) => list.map(({ id }) => id));
    });

    expect(result).toMatchObject({ value: [["y"], ["z", "x", "new"], ["x", "new"]] });
  });

  it.each<
    readonly [
      string,
      (
        draft: Parameters<Parameters<ReturnType<typeof createOwned>["timeline"]["update"]>[0]>[0],
      ) => unknown,
    ]
  >([
    ["DUPLICATE_ID", (draft) => draft.addItem(item("x", 0, 1))],
    ["UNKNOWN_TRACK", (draft) => draft.updateItem("x", { trackId: "nowhere" })],
    ["INVALID_EXTENT", (draft) => draft.updateItem("x", { data: { start: 5, end: 1 } })],
    [MUTATION_CODES.NOT_FOUND, (draft) => draft.removeItem("nothing")],
    [MUTATION_CODES.TRACK_NOT_EMPTY, (draft) => draft.removeTrack("a")],
    ["DUPLICATE_ID", (draft) => draft.addTrack(track("a"))],
    ["LOCKED", () => refuse({ code: "LOCKED", message: "It is locked.", severity: "error" })],
  ])("keeps nothing when refused: %s", (code, recipe) => {
    const { timeline, onContentChange } = createOwned();
    const before = timeline.getItems();
    const refusals: unknown[] = [];
    timeline.subscribeRefusals((refusal) => refusals.push(refusal));
    const result = timeline.update(
      (draft) => {
        draft.updateItem("y", { trackId: "b" });
        recipe(draft);
      },
      { label: "Try" },
    );

    expect(result).toMatchObject({ ok: false, diagnostics: [{ code }] });
    expect(timeline.getItems()).toBe(before);
    expect(onContentChange).not.toHaveBeenCalled();
    expect(refusals).toMatchObject([{ label: "Try", diagnostics: [{ code }] }]);
  });

  it("discards itself, and rethrows, when the recipe throws anything else", () => {
    const { timeline } = createOwned();

    expect(() =>
      timeline.update((draft) => {
        draft.removeItem("x");
        throw new Error("Bug.");
      }),
    ).toThrow("Bug.");
    expect(timeline.getItem("x")).toBeDefined();
  });

  it("refuses to be nested, asynchronous, or changed once it ended", () => {
    const { timeline } = createOwned();

    expect(() => timeline.update(() => timeline.update(() => 1))).toThrow(TimelineUsageError);
    expect(() => timeline.update(() => Promise.resolve())).toThrow(TimelineUsageError);
    const result = timeline.update((draft) => draft);
    expect(() => (result.ok ? result.value.removeItem("x") : undefined)).toThrow(
      TimelineUsageError,
    );
  });

  it("changes tracks", () => {
    const { timeline } = createOwned();
    timeline.update((draft) => {
      draft.addTrack(track("c"));
      draft.updateTrack("a", { label: "First" });
      draft.removeItem("z");
      draft.removeTrack("b");
    });

    expect(timeline.getTracks().map(({ id, data }) => [id, data.label])).toEqual([
      ["a", "First"],
      ["c", "c"],
    ]);
  });

  it("tells nothing when nothing changes", () => {
    const { timeline, onContentChange } = createOwned();
    const listener = vi.fn();
    timeline.subscribe(listener);
    const { data } = item("x", 0, 10);
    const result = timeline.update((draft) => draft.updateItem("x", { trackId: "a" }) && data);

    expect(result).toMatchObject({ ok: true, changes: [] });
    expect(onContentChange).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("is reconciled with the state, in the same change", () => {
    const timeline = createTimeline({
      ...start,
      features: standardTimelineFeatures(),
      contentOwner: "timeline",
    });
    timeline.selectItem("x");
    const seen: unknown[] = [];
    timeline.subscribe(() =>
      seen.push([timeline.getItems().length, timeline.getSelection().items]),
    );
    timeline.update((draft) => draft.removeItem("x"));

    expect(seen).toEqual([[2, []]]);
  });

  it("is made one of a batch, or not at all with it", () => {
    const { timeline, onContentChange } = createOwned();
    timeline.batch(() => {
      timeline.update((draft) => draft.removeItem("x"), { label: "One" });
      timeline.update((draft) => draft.removeItem("y"), { label: "Two" });
    });
    expect(onContentChange).toHaveBeenCalledOnce();
    expect(onContentChange.mock.lastCall?.[0]).toMatchObject({
      label: "Two",
      changes: [{ op: "item.remove" }, { op: "item.remove" }],
    });

    expect(() =>
      timeline.batch(() => {
        timeline.update((draft) => draft.removeItem("z"));
        throw new Error("Stop.");
      }),
    ).toThrow("Stop.");
    expect(timeline.getItem("z")).toBeDefined();
    expect(onContentChange).toHaveBeenCalledOnce();
  });
});

describe("contentOwner", () => {
  it("only proposes changes to the application holding the records", () => {
    const onContentChange = vi.fn<(update: ContentUpdate) => void>();
    const timeline = createTimeline({ ...start, onContentChange });
    const result = timeline.update((draft) => draft.removeItem("x"));

    expect(result.ok).toBe(true);
    expect(timeline.getItem("x")).toBeDefined();
    const proposed = onContentChange.mock.lastCall?.[0];
    expect(proposed?.items.map(({ id }) => id)).toEqual(["y", "z"]);

    timeline.setOptions((options) => ({
      ...options,
      items: options.items.filter(({ id }) => id !== "x"),
    }));
    expect(timeline.getItem("x")).toBeUndefined();
  });

  it("builds the proposals of a batch on each other, as one", () => {
    const onContentChange = vi.fn<(update: ContentUpdate) => void>();
    const timeline = createTimeline({ ...start, onContentChange });
    timeline.batch(() => {
      timeline.update((draft) => draft.updateItem("x", { trackId: "b" }));
      timeline.update((draft) => draft.removeItem("z"));
    });

    expect(onContentChange).toHaveBeenCalledOnce();
    expect(
      onContentChange.mock.lastCall?.[0].items.map(({ id, trackId }) => [id, trackId]),
    ).toEqual([
      ["x", "b"],
      ["y", "a"],
    ]);
  });

  it("refuses changes the application does not take", () => {
    const timeline = createTimeline(start);

    expect(timeline.update((draft) => draft.removeItem("x"))).toMatchObject({
      ok: false,
      diagnostics: [{ code: MUTATION_CODES.CONTENT_NOT_OWNED }],
    });
  });

  it("keeps what the timeline holds, whatever it is given later", () => {
    const { timeline } = createOwned();
    timeline.update((draft) => draft.removeItem("x"));
    timeline.setOptions((options) => ({ ...options, items: [item("other", 0, 1)] }));

    expect(timeline.getItems().map(({ id }) => id)).toEqual(["y", "z"]);
  });
});

describe("dryRun", () => {
  it("tells what an update would change, or why not, without making it", () => {
    const { timeline, onContentChange } = createOwned();
    const refused = vi.fn();
    timeline.subscribeRefusals(refused);

    expect(timeline.dryRun((draft) => draft.removeItem("x"))).toMatchObject({
      ok: true,
      changes: [{ op: "item.remove" }],
    });
    expect(timeline.dryRun((draft) => draft.removeItem("nothing")).ok).toBe(false);
    expect(timeline.getItem("x")).toBeDefined();
    expect(onContentChange).not.toHaveBeenCalled();
    expect(refused).not.toHaveBeenCalled();
  });
});

describe("checkUpdate", () => {
  const protectedFeature = defineTimelineFeature({
    name: "protected",
    checkUpdate: ({ changes, reader }, timeline) =>
      [...getChangedItems(changes)]
        .filter(([id]) => timeline.getItem(id)?.id === "x" && reader.getItem(id) === undefined)
        .map(([id]) => ({
          code: "PROTECTED",
          message: "It is protected.",
          severity: "error",
          item: id,
        })),
  });
  const create = () =>
    createTimeline({
      ...start,
      features: timelineFeatures({ ...features, protected: protectedFeature }),
      contentOwner: "timeline",
    });

  it("refuses what features do not let, as the update leaves it, dry runs included", () => {
    const timeline = create();
    const recipe = (draft: Parameters<Parameters<typeof timeline.update>[0]>[0]): void => {
      draft.removeItem("y");
      draft.removeItem("x");
    };

    expect(timeline.update(recipe)).toMatchObject({
      ok: false,
      diagnostics: [{ code: "PROTECTED" }],
    });
    expect(timeline.dryRun(recipe).ok).toBe(false);
    expect(timeline.getItems()).toHaveLength(3);
  });

  it("is skipped by updates that ask for it", () => {
    const timeline = create();

    expect(timeline.update((draft) => draft.removeItem("x"), { check: false }).ok).toBe(true);
  });
});

describe("itemTypeMembers", () => {
  const colorsFeature = defineTimelineFeature({
    name: "colors",
    itemDefinition: featureType<{ readonly color?: string }>(),
    createTimeline: (timeline) => ({
      getColor: (type: string) => timeline.getOption("itemTypes")[type]?.color,
    }),
  });
  const red = defineTimelineFeature({
    name: "red",
    dependencies: [intervalsFeature, colorsFeature],
    itemTypeMembers: { interval: { color: "red" } },
  });

  it("add members to types other features declare, the application deciding over them", () => {
    const list = { ...features, colors: colorsFeature, red };
    const timeline = createTimeline({ ...start, features: list });
    const other = createTimeline({
      ...start,
      features: list,
      itemTypes: { interval: { color: "blue" } },
    });

    expect([timeline.getColor("interval"), other.getColor("interval")]).toEqual(["red", "blue"]);
  });

  it("are refused when two features give them, or they belong to the declaring one", () => {
    const blue = defineTimelineFeature({
      name: "blue",
      dependencies: [intervalsFeature, colorsFeature],
      itemTypeMembers: { interval: { color: "blue" } },
    });
    const extent = defineTimelineFeature({
      name: "extent",
      dependencies: [intervalsFeature, colorsFeature],
      // @ts-expect-error -- It belongs to the feature declaring the type.
      itemTypeMembers: { interval: { getExtent: () => ({ kind: "point", time: 0 }) } },
    });

    expect(() =>
      createTimeline({ ...start, features: { ...features, colors: colorsFeature, red, blue } }),
    ).toThrow('"color" of the item type "interval" is given by two features');
    expect(() =>
      createTimeline({ ...start, features: { ...features, colors: colorsFeature, extent } }),
    ).toThrow("belongs to the feature declaring it");
    expect(itemType<number>({ getExtent: () => ({ kind: "point", time: 0 }) })).toBeDefined();
  });
});
