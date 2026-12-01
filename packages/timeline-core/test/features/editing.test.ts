import { describe, expect, it, vi } from "vitest";

import {
  type ContentUpdate,
  createTimeline,
  defineTimelineFeature,
  type EditConstraint,
  editableTimelineFeatures,
  editingFeature,
  EDITING_CODES,
  type EditingItemDefinition,
  type EditRule,
  type EditTransform,
  GENERIC_EDITING_CODES,
  genericEditingFeature,
  itemType,
  limitOverlaps,
  MUTATION_CODES,
  standardTimelineFeatures,
  timelineFeatures,
} from "../../src/index.ts";

const toTracks = (...ids: readonly string[]) =>
  ids.map((id) => ({ id, type: "track", data: { label: id } }) as const);
const interval = (id: string, trackId: string, start: number, end?: number) =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;
const point = (id: string, trackId: string, time: number) =>
  ({ id, type: "point", trackId, data: { time } }) as const;

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...editableTimelineFeatures(),
  genericEditing: genericEditingFeature,
});

const ITEMS = [
  interval("a1", "a", 100, 200),
  interval("a2", "a", 300, 400),
  interval("b1", "b", 100, 150),
  interval("open", "c", 500),
  point("p", "c", 50),
];

const create = () => {
  const onContentChange = vi.fn<(update: ContentUpdate) => void>();
  const timeline = createTimeline({
    features,
    tracks: toTracks("a", "b", "c"),
    items: ITEMS,
    contentOwner: "timeline",
    onContentChange,
    initialState: {
      range: { start: 0, end: 1_000 },
      viewportSize: { width: 1_000, height: 300 },
      snapping: false,
    },
  });

  return { timeline, onContentChange };
};

type Edited = ReturnType<typeof create>["timeline"];

const getTimes = (timeline: Edited, id: string) => {
  const item = timeline.getContentModel().itemsById.get(id);
  const extent = timeline.getResolvedExtent(id);

  return [item?.trackId, extent?.start, extent?.end];
};
const getCodes = (result: ReturnType<Edited["moveItem"]>) =>
  result.ok ? [] : result.diagnostics.map(({ code }) => code);

describe("editingFeature", () => {
  it("moves, resizes, splits and removes items as their types mean it", () => {
    const { timeline, onContentChange } = create();
    timeline.moveItem("a1", { trackId: "b", start: 220 });
    expect(getTimes(timeline, "a1")).toEqual(["b", 220, 320]);
    timeline.moveItem("a1", { start: 0 });
    expect(getTimes(timeline, "a1")).toEqual(["b", 0, 100]);

    timeline.resizeItem("a1", { edge: "end", time: 60 });
    timeline.resizeItem("a1", { edge: "start", time: 20 });
    expect(getTimes(timeline, "a1")).toEqual(["b", 20, 60]);

    const split = timeline.splitItem("a1", 30);
    expect(split).toMatchObject({ ok: true, value: ["a1", "a1:30"] });
    expect([getTimes(timeline, "a1"), getTimes(timeline, "a1:30")]).toEqual([
      ["b", 20, 30],
      ["b", 30, 60],
    ]);

    timeline.removeItems(["a1", "a2"]);
    expect(timeline.getItems().map(({ id }) => id)).toEqual(["b1", "open", "p", "a1:30"]);
    expect(onContentChange.mock.calls.map(([{ label }]) => label)).toEqual([
      "Move",
      "Move",
      "Resize",
      "Resize",
      "Split",
      "Delete",
    ]);
  });

  it("refuses what cannot be, changing nothing", () => {
    const { timeline } = create();

    expect(getCodes(timeline.moveItem("nothing", { start: 0 }))).toEqual([
      MUTATION_CODES.NOT_FOUND,
    ]);
    expect(getCodes(timeline.moveItem("a1", { trackId: "nowhere" }))).toEqual(["UNKNOWN_TRACK"]);
    expect(getCodes(timeline.resizeItem("a1", { edge: "end", time: 100 }))).toEqual([
      GENERIC_EDITING_CODES.EMPTY_INTERVAL,
    ]);
    expect(timeline.splitItem("a1", 200)).toMatchObject({
      diagnostics: [{ code: GENERIC_EDITING_CODES.OUT_OF_INTERVAL }],
    });
    expect(getCodes(timeline.resizeItem("p", { edge: "end", time: 60 }))).toEqual([
      EDITING_CODES.UNSUPPORTED_OPERATION,
    ]);
    expect(timeline.getItems()).toEqual(ITEMS);
  });

  it("moves items together, or not at all", () => {
    const { timeline, onContentChange } = create();
    timeline.moveItems({ a1: { start: 150 }, a2: { start: 350 }, p: { trackId: "a" } });
    expect([getTimes(timeline, "a1"), getTimes(timeline, "a2"), getTimes(timeline, "p")]).toEqual([
      ["a", 150, 250],
      ["a", 350, 450],
      ["a", 50, 50],
    ]);
    expect(onContentChange).toHaveBeenCalledOnce();

    const result = timeline.moveItems({ a1: { start: 0 }, a2: { trackId: "nowhere" } });
    expect(result.ok).toBe(false);
    expect(getTimes(timeline, "a1")).toEqual(["a", 150, 250]);
  });

  it("tells what can be done, as types, rules and reading say", () => {
    const { timeline } = create();
    expect(timeline.canEditItem("a1", "split")).toBe(true);
    expect(timeline.canEditItem("p", "resizeEnd")).toBe(false);
    expect(timeline.canEditItem("nothing", "move")).toBe(false);

    const locked: EditRule = {
      canEdit: ({ id }, operation) => id !== "a1" || operation !== "move",
    };
    timeline.setOptions((options) => ({ ...options, editRules: { locked } }));
    expect(timeline.canEditItem("a1", "move")).toBe(false);
    expect(getCodes(timeline.moveItem("a1", { start: 0 }))).toEqual([EDITING_CODES.NOT_EDITABLE]);

    timeline.setOptions((options) => ({ ...options, readOnly: true }));
    expect(timeline.canEditItem("a2", "move")).toBe(false);
    expect(getCodes(timeline.moveItem("a2", { start: 0 }))).toEqual([EDITING_CODES.READ_ONLY]);
    expect(timeline.update((draft) => draft.removeItem("a2")).ok).toBe(true);
  });

  it("rounds to what the time unit allows, whether it snaps or not", () => {
    const { timeline } = create();
    timeline.setOptions((options) => ({
      ...options,
      timeAdapter: { ...timeline.getTimeAdapter(), quantize: (time) => Math.round(time / 10) * 10 },
    }));
    timeline.moveItem("a1", { start: 107 });

    expect(getTimes(timeline, "a1")).toEqual(["a", 110, 210]);
  });

  it("keeps items off tracks that do not accept them", () => {
    const { timeline } = create();
    const strict = createTimeline({
      features,
      tracks: toTracks("a"),
      items: [interval("x", "a", 0, 1), point("p", "a", 0)],
      contentOwner: "timeline",
      trackTypes: { track: { accepts: ["interval"] } },
    });

    expect(strict.moveItem("x", { start: 5 }).ok).toBe(true);
    expect(getCodes(strict.moveItem("p", { start: 5 }))).toEqual([EDITING_CODES.TYPE_NOT_ACCEPTED]);
    expect(timeline.moveItem("p", { trackId: "a" }).ok).toBe(true);
  });

  it("checks every update against contributed constraints, as it would be made", () => {
    const early: EditConstraint = {
      check: ({ items, reader }) =>
        items
          .filter((item) => reader.getTrackItems(item.trackId).length > 2)
          .map(({ id }) => ({ code: "FULL", message: "Full.", severity: "error", item: id })),
    };
    const feature = defineTimelineFeature({
      name: "early",
      dependencies: [editingFeature],
      contributions: { constraints: { early } },
    });
    const timeline = createTimeline({
      features: timelineFeatures({ ...features, feature }),
      tracks: toTracks("a", "b", "c"),
      items: ITEMS,
      contentOwner: "timeline",
    });

    expect(timeline.moveItem("b1", { trackId: "a" })).toMatchObject({
      diagnostics: [{ code: "FULL", item: "b1" }],
    });
    expect(timeline.update((draft) => draft.addItem(interval("n", "c", 0, 1))).ok).toBe(false);
    expect(timeline.moveItems({ b1: { trackId: "a" }, a1: { trackId: "b" } }).ok).toBe(true);
  });
});

describe("limitOverlaps", () => {
  const createLimited = (capacity?: number) =>
    createTimeline({
      features,
      tracks: toTracks("a", "b"),
      items: [
        interval("x", "a", 0, 10),
        interval("y", "a", 10, 20),
        interval("z", "b", 5, 15),
        interval("w", "b", 100, 110),
        interval("bad1", "b", 200, 220),
        interval("bad2", "b", 210, 230),
      ],
      contentOwner: "timeline",
      constraints: { capacity: limitOverlaps(capacity === undefined ? {} : { capacity }) },
    });

  it("lets items touch, and refuses that they overlap", () => {
    const timeline = createLimited();

    expect(timeline.moveItem("w", { trackId: "a", start: 20 }).ok).toBe(true);
    expect(getCodes(timeline.moveItem("w", { trackId: "a", start: 19 }))).toEqual([
      EDITING_CODES.TOO_MANY_OVERLAPS,
    ]);
  });

  it("lets as many as may be at once", () => {
    const timeline = createLimited(2);

    expect(timeline.moveItem("z", { trackId: "a" }).ok).toBe(true);
    expect(timeline.moveItem("w", { trackId: "a", start: 0 }).ok).toBe(false);
  });

  it("leaves alone overlaps among what does not change", () => {
    const timeline = createLimited();

    expect(timeline.moveItem("w", { start: 120 }).ok).toBe(true);
    expect(timeline.moveItem("bad1", { start: 205 }).ok).toBe(false);
    expect(timeline.moveItem("bad1", { start: 150 }).ok).toBe(true);
  });
});

describe("beginMove", () => {
  it("previews where items would go, and moves them once it ends", () => {
    const { timeline, onContentChange } = create();
    timeline.selectItem("a1");
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 20, trackId: "b" });
    gesture.update({ delta: 35, trackId: "b" });

    expect(getTimes(timeline, "a1")).toEqual(["b", 135, 235]);
    expect(timeline.getTrackRow("b")?.items.map(({ id }) => id)).toEqual(["b1", "a1"]);
    expect(timeline.getItem("a1")).toBe(timeline.getItems()[0]);
    expect(timeline.getItem("a1")?.trackId).toBe("a");
    expect(timeline.isItemSelected("a1")).toBe(true);
    expect(onContentChange).not.toHaveBeenCalled();

    expect(gesture.end().ok).toBe(true);
    expect(getTimes(timeline, "a1")).toEqual(["b", 135, 235]);
    expect(timeline.getItem("a1")?.trackId).toBe("b");
    expect(timeline.getEditPreview()).toBeUndefined();
    expect(onContentChange).toHaveBeenCalledOnce();
  });

  it("moves items together, as far, and as many tracks further", () => {
    const { timeline } = create();
    const gesture = timeline.beginMove(["a1", "b1"]);
    gesture.update({ delta: 10, trackId: "b" });
    expect([getTimes(timeline, "a1"), getTimes(timeline, "b1")]).toEqual([
      ["b", 110, 210],
      ["c", 110, 160],
    ]);

    // There is no track after c: what could not be stays where it could.
    gesture.update({ delta: 10, trackId: "c" });
    expect(timeline.getEditPreview()?.diagnostics.map(({ code }) => code)).toEqual([
      EDITING_CODES.NO_TRACK,
    ]);
    expect(getTimes(timeline, "b1")).toEqual(["c", 110, 160]);
    expect(gesture.end().ok).toBe(false);
    expect(getTimes(timeline, "a1")).toEqual(["a", 100, 200]);
  });

  it("tells what would be refused while previewing it, as the update then is", () => {
    const { timeline } = create();
    timeline.setOptions((options) => ({
      ...options,
      constraints: { capacity: limitOverlaps() },
    }));
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 0, trackId: "b" });
    const previewed = timeline.getEditPreview()?.diagnostics;

    expect(previewed?.map(({ code }) => code)).toEqual([EDITING_CODES.TOO_MANY_OVERLAPS]);
    expect(timeline.getItemFlags("a1")).toEqual(["preview", "refused"]);
    expect(gesture.end()).toMatchObject({ ok: false, diagnostics: previewed });

    gesture.update({ delta: 300 });
    expect(timeline.getEditPreview()).toBeUndefined();
  });

  it("changes nothing when cancelled", () => {
    const { timeline, onContentChange } = create();
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 50 });
    gesture.cancel();

    expect(getTimes(timeline, "a1")).toEqual(["a", 100, 200]);
    expect(timeline.getItemFlags("a1")).toEqual([]);
    expect(onContentChange).not.toHaveBeenCalled();
  });

  it("is cancelled when what it moves changes or goes, and only then", () => {
    const { timeline } = create();
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 50 });
    timeline.update((draft) => draft.removeItem("b1"));
    expect(timeline.getEditPreview()).toBeDefined();

    timeline.update((draft) => draft.updateItem("a1", { data: { start: 0, end: 10 } }));
    expect(timeline.getEditPreview()).toBeUndefined();
    gesture.update({ delta: 70 });
    expect(getCodes(gesture.end())).toEqual([EDITING_CODES.GESTURE_OUTDATED]);
    expect(getTimes(timeline, "a1")).toEqual(["a", 0, 10]);
  });

  it("is refused at its end when the timeline became one to read meanwhile", () => {
    const { timeline } = create();
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 50 });
    timeline.setOptions((options) => ({ ...options, readOnly: true }));

    expect(getCodes(gesture.end())).toEqual([EDITING_CODES.READ_ONLY]);
  });

  it("proposes one change to the application holding the records", () => {
    const onContentChange = vi.fn<(update: ContentUpdate) => void>();
    const timeline = createTimeline({
      features,
      tracks: toTracks("a", "b", "c"),
      items: ITEMS,
      onContentChange,
    });
    const gesture = timeline.beginMove(["a1", "a2"]);
    gesture.update({ delta: 5, free: true });
    gesture.end();

    expect(onContentChange).toHaveBeenCalledOnce();
    expect(onContentChange.mock.lastCall?.[0].changes).toHaveLength(2);
    expect(getTimes(timeline, "a1")).toEqual(["a", 100, 200]);
  });

  it("goes through contributed transforms, unless it is free", () => {
    const end = vi.fn<NonNullable<EditTransform["end"]>>();
    const tens: EditTransform = {
      transform: ({ delta }) => Math.round(delta / 10) * 10,
      end,
    };
    const { timeline } = create();
    timeline.setOptions((options) => ({ ...options, editTransforms: { tens } }));
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 14 });
    expect(getTimes(timeline, "a1")).toEqual(["a", 110, 210]);
    expect(end).not.toHaveBeenCalled();

    gesture.update({ delta: 14, free: true });
    expect(getTimes(timeline, "a1")).toEqual(["a", 114, 214]);
    expect(end).toHaveBeenCalledOnce();
    gesture.end();
    expect(end).toHaveBeenCalledTimes(2);
  });
});

describe("beginResize", () => {
  it("previews and moves one end", () => {
    const { timeline } = create();
    const gesture = timeline.beginResize("a1", "start");
    gesture.update({ delta: -30 });
    expect(getTimes(timeline, "a1")).toEqual(["a", 70, 200]);

    // It cannot last no time: it stays as it could be.
    gesture.update({ delta: 100 });
    expect(getTimes(timeline, "a1")).toEqual(["a", 70, 200]);
    expect(timeline.getItemFlags("a1")).toContain("refused");
    gesture.update({ delta: 50 });
    gesture.end();
    expect(getTimes(timeline, "a1")).toEqual(["a", 150, 200]);
  });
});

describe("snappingFeature", () => {
  const createSnapping = () => {
    const { timeline } = create();
    timeline.setSnapping(true);
    timeline.setOptions((options) => ({
      ...options,
      markers: [{ id: "m", time: 640 }],
      snapThreshold: 10,
    }));

    return timeline;
  };
  const move = (timeline: Edited, delta: number) => {
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta });

    return { gesture, guides: timeline.getSnapGuides() };
  };

  it("takes edits to the nearest time, of any of those they move", () => {
    const timeline = createSnapping();
    // The end, at 200, comes near the start of a2, at 300.
    const { guides, gesture } = move(timeline, 94);
    expect(getTimes(timeline, "a1")).toEqual(["a", 200, 300]);
    expect(guides.map(({ time, source }) => [time, source])).toContainEqual([300, "item"]);

    gesture.update({ delta: 434 });
    expect(getTimes(timeline, "a1").slice(1)).toEqual([540, 640]);
    expect(timeline.getSnapGuides().map(({ source }) => source)).toContain("marker");
  });

  it("ignores the times of what it moves, and those too far", () => {
    const timeline = createSnapping();
    timeline.setOptions((options) => ({ ...options, snapThreshold: 1 }));
    const { guides } = move(timeline, 3);

    expect(getTimes(timeline, "a1")).toEqual(["a", 103, 203]);
    expect(guides).toEqual([]);
  });

  it("prefers the highest priority among times as near, such as the cursor over ticks", () => {
    const timeline = createSnapping();
    timeline.setCursor(700);
    const { guides } = move(timeline, 497);

    expect(getTimes(timeline, "a1").slice(1)).toEqual([600, 700]);
    expect(guides.find(({ time }) => time === 700)?.source).toBe("cursor");
  });

  it("draws guides while it edits, and no longer once it ended or is free", () => {
    const timeline = createSnapping();
    const { gesture } = move(timeline, 94);
    expect(timeline.getViewOverlays().some(({ overlay }) => overlay.role === "snap")).toBe(true);

    gesture.update({ delta: 94, free: true });
    expect(timeline.getSnapGuides()).toEqual([]);
    expect(getTimes(timeline, "a1")).toEqual(["a", 194, 294]);
    gesture.update({ delta: 94 });
    gesture.end();
    expect(timeline.getSnapGuides()).toEqual([]);
  });

  it("can be turned off", () => {
    const timeline = createSnapping();
    timeline.setSnapping(false);
    move(timeline, 94);

    expect(getTimes(timeline, "a1")).toEqual(["a", 194, 294]);
  });

  it("tells a snap that is refused apart from one that is not", () => {
    const timeline = createSnapping();
    timeline.setOptions((options) => ({
      ...options,
      constraints: { capacity: limitOverlaps() },
    }));
    const gesture = timeline.beginMove(["a1"]);
    gesture.update({ delta: 194 });

    expect(timeline.getSnapGuides()).not.toEqual([]);
    expect(timeline.getItemFlags("a1")).toContain("refused");
  });
});

describe("editingViewFeature", () => {
  it("lets items be grabbed where their type lets them be edited", () => {
    const { timeline } = create();

    expect(timeline.canGrabItem("a1", "start")).toBe(true);
    expect(timeline.canGrabItem("p", "body")).toBe(true);
    expect(timeline.canGrabItem("p", "end")).toBe(false);
    expect(timeline.grabItem("p", "end", 50)).toBeUndefined();
    expect(timeline.canGrabItem("nothing", "body")).toBe(false);
  });

  it("moves what is selected with what is grabbed, and resizes the end grabbed", () => {
    const { timeline } = create();
    timeline.setSelection({ items: ["a2", "a1"] });
    const move = timeline.grabItem("a1", "body", 120);
    move?.update({ time: 130 });
    move?.end();
    expect([getTimes(timeline, "a1"), getTimes(timeline, "a2")]).toEqual([
      ["a", 110, 210],
      ["a", 310, 410],
    ]);

    const alone = timeline.grabItem("b1", "end", 150);
    alone?.update({ time: 170 });
    alone?.end();
    expect(getTimes(timeline, "b1")).toEqual(["b", 100, 170]);
  });
});

describe("operations", () => {
  interface ClipData {
    readonly position: number;
    readonly duration: number;
    readonly sourceOffset: number;
  }

  const clips = defineTimelineFeature({
    name: "clips",
    dependencies: [editingFeature],
    itemTypes: {
      clip: itemType<ClipData, EditingItemDefinition>({
        getExtent: ({ data: { position, duration } }) => ({
          kind: "interval",
          start: position,
          end: position + duration,
        }),
        operations: {
          resizeStart: (draft, { id, data }, time) => {
            const delta = time - data.position;
            draft.updateItem(id, {
              data: {
                position: time,
                duration: data.duration - delta,
                sourceOffset: data.sourceOffset + delta,
              },
            });
          },
        },
      }),
    },
  });

  it("are those of the type, which may change more than its times, and are all it supports", () => {
    const timeline = createTimeline({
      features: timelineFeatures({ ...features, clips }),
      tracks: toTracks("a"),
      items: [
        {
          id: "c",
          type: "clip",
          trackId: "a",
          data: { position: 100, duration: 50, sourceOffset: 10 },
        },
      ],
      contentOwner: "timeline",
    });
    timeline.resizeItem("c", { edge: "start", time: 110 });

    expect(timeline.getItem("c")?.data).toEqual({ position: 110, duration: 40, sourceOffset: 20 });
    expect(timeline.canEditItem("c", "move")).toBe(false);
  });
});
