import { describe, expect, it, vi } from "vitest";

import {
  type ContentUpdate,
  createFrameAdapter,
  createTimeline,
  editableTimelineFeatures,
  genericEditingFeature,
  historyFeature,
  type IntervalData,
  limitOverlaps,
  playbackFeature,
  type PointData,
  standardTimelineFeatures,
  timelineFeatures,
  type TimelineItem,
  type TimelineTrack,
  type TrackData,
} from "../../src/index.ts";

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...editableTimelineFeatures(),
  genericEditing: genericEditingFeature,
  history: historyFeature,
});
type Track = TimelineTrack<"track", TrackData>;
type Item = TimelineItem<"interval", IntervalData> | TimelineItem<"point", PointData>;

const interval = (id: string, start: number, end: number, trackId = "a") =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;
const start = {
  features,
  tracks: (["a", "b"] as const).map((id) => ({ id, type: "track", data: { label: id } }) as const),
  items: [interval("x", 0, 10), interval("y", 20, 30), interval("z", 40, 50)],
  initialState: { snapping: false },
};

const createOwned = () => createTimeline({ ...start, contentOwner: "timeline" });
const getStarts = (timeline: ReturnType<typeof createOwned>) =>
  timeline
    .getItems()
    .map(({ id, trackId }) => [id, trackId, timeline.getResolvedExtent(id)?.start]);

describe("historyFeature", () => {
  it("makes one step of updates with the same merge key that follow each other", () => {
    const timeline = createOwned();
    const nudge = (id: string) => {
      const gesture = timeline.beginMove([id]);
      gesture.update({ delta: 1 });
      gesture.end({ mergeKey: `nudge:${id}` });
    };
    const getSteps = () => timeline.getHistory().past.length;
    nudge("x");
    nudge("x");
    nudge("x");
    expect(getSteps()).toBe(1);
    nudge("y");
    nudge("x");
    expect(getSteps()).toBe(3);
    timeline.moveItem("x", { start: 8 });
    timeline.moveItem("x", { start: 9 });
    expect(getSteps()).toBe(5);

    for (let count = 0; count < 4; count += 1) timeline.undo();
    expect(getStarts(timeline)[0]).toEqual(["x", "a", 3]);
    // What was undone is forgotten, so a step starts again.
    nudge("x");
    expect(getSteps()).toBe(2);
    timeline.undo();
    timeline.undo();
    expect(getStarts(timeline)[0]).toEqual(["x", "a", 0]);
    expect(getSteps()).toBe(0);
  });

  it("undoes and does again, putting records back as they were, in order", () => {
    const timeline = createOwned();
    const before = timeline.getItems();
    timeline.removeItems(["x", "y"]);
    timeline.update((draft) => {
      draft.addTrack({ id: "c", type: "track", data: { label: "c" } });
      draft.updateItem("z", { trackId: "c" });
      draft.removeTrack("a");
    });
    const after = timeline.getItems();

    expect(timeline.undo()).toBe(true);
    expect(timeline.getTracks().map(({ id }) => id)).toEqual(["a", "b"]);
    expect(timeline.undo()).toBe(true);
    expect(timeline.getItems()).toEqual(before);
    expect(timeline.undo()).toBe(false);

    timeline.redo();
    timeline.redo();
    expect(timeline.getItems()).toEqual(after);
    expect(timeline.getTracks().map(({ id }) => id)).toEqual(["b", "c"]);
    expect(timeline.redo()).toBe(false);
  });

  it("makes a gesture one step, and nothing of what is not an update", () => {
    const timeline = createOwned();
    const gesture = timeline.beginMove(["x"]);
    for (let delta = 1; delta < 20; delta += 1) gesture.update({ delta });
    timeline.selectItem("y");
    timeline.panBy(4);
    timeline.setCursor(8);
    expect(timeline.canUndo()).toBe(false);

    gesture.end();
    timeline.batch(() => {
      timeline.moveItem("y", { start: 100 });
      timeline.moveItem("z", { start: 200 });
    });
    expect(timeline.getHistory().past.map(({ label }) => label)).toEqual(["Move", "Move"]);

    timeline.undo();
    expect(getStarts(timeline)).toEqual([
      ["x", "a", 19],
      ["y", "a", 20],
      ["z", "a", 40],
    ]);
  });

  it("forgets what was undone once something else is done", () => {
    const timeline = createOwned();
    timeline.moveItem("x", { start: 5 });
    timeline.undo();
    expect(timeline.canRedo()).toBe(true);

    timeline.moveItem("y", { start: 5 });
    expect(timeline.canRedo()).toBe(false);
  });

  it("puts back what may not be done now", () => {
    const timeline = createOwned();
    timeline.moveItem("x", { start: 25 });
    timeline.moveItem("x", { start: 100 });
    timeline.setOptions((options) => ({ ...options, constraints: { one: limitOverlaps() } }));

    expect(timeline.undo()).toBe(true);
    expect(getStarts(timeline)[0]).toEqual(["x", "a", 25]);
  });

  it("keeps as many steps as asked", () => {
    const timeline = createOwned();
    timeline.setOptions((options) => ({ ...options, historyLimit: 2 }));
    for (const time of [1, 2, 3]) timeline.moveItem("x", { start: time });
    timeline.undo();
    timeline.undo();

    expect(timeline.undo()).toBe(false);
    expect(getStarts(timeline)[0]).toEqual(["x", "a", 1]);
  });

  it("is cleared by updates that rules keep from being steps", () => {
    const timeline = createOwned();
    timeline.setOptions((options) => ({
      ...options,
      historyRules: { remote: { shouldRecord: ({ origin }) => origin !== "remote" } },
    }));
    timeline.moveItem("x", { start: 5 });
    timeline.update((draft) => draft.removeItem("z"), { origin: "remote" });

    expect(timeline.canUndo()).toBe(false);
  });

  describe("of records the application holds", () => {
    const createHeld = () => {
      const updates: ContentUpdate<Track, Item>[] = [];
      const timeline = createTimeline({
        ...start,
        onContentChange: (update) => updates.push(update),
      });
      const accept = (): void => {
        const update = updates.at(-1);
        timeline.setOptions((options) => ({
          ...options,
          // As an application that copies what it is proposed.
          items: (update?.items ?? options.items).map((item) => ({ ...item })),
        }));
      };

      return { timeline, updates, accept };
    };

    it("makes a step of what it accepts, and none of what it does not", () => {
      const { timeline, accept } = createHeld();
      timeline.moveItem("x", { start: 5 });
      expect(timeline.canUndo()).toBe(false);

      accept();
      expect(timeline.canUndo()).toBe(true);
      timeline.moveItem("x", { start: 80 });
      expect(timeline.getHistory().past).toHaveLength(1);
    });

    it("proposes to undo, which is done once it accepts", () => {
      const { timeline, updates, accept } = createHeld();
      timeline.moveItem("x", { start: 5 });
      accept();
      timeline.undo();
      expect(updates.at(-1)).toMatchObject({ origin: "history", label: "Move" });
      expect(getStarts(timeline)[0]).toEqual(["x", "a", 5]);
      expect(timeline.canRedo()).toBe(false);

      accept();
      expect(getStarts(timeline)[0]).toEqual(["x", "a", 0]);
      expect([timeline.canUndo(), timeline.canRedo()]).toEqual([false, true]);
    });

    it("is cleared by records given otherwise, which undoing would overwrite", () => {
      const { timeline, accept } = createHeld();
      timeline.moveItem("x", { start: 5 });
      accept();
      timeline.setOptions((options) => ({ ...options, items: options.items.slice(1) }));

      expect(timeline.canUndo()).toBe(false);
    });

    it("is kept when the same records are given again", () => {
      const { timeline, accept } = createHeld();
      timeline.moveItem("x", { start: 5 });
      accept();
      timeline.setOptions((options) => ({
        ...options,
        items: options.items.map((item) => ({ ...item })),
      }));

      expect(timeline.canUndo()).toBe(true);
    });
  });
});

describe("subscribeUpdates", () => {
  it("hears of updates alone, with the records before them", () => {
    const timeline = createTimeline({ ...start, onContentChange: () => undefined });
    const listener = vi.fn();
    const stop = timeline.subscribeUpdates(listener);
    timeline.setOptions((options) => ({ ...options, items: options.items.slice(0, 1) }));
    expect(listener).not.toHaveBeenCalled();

    timeline.moveItem("x", { start: 5 });
    expect(listener.mock.lastCall?.[0]).toMatchObject({
      label: "Move",
      previous: { items: [{ id: "x", data: { start: 0 } }] },
      items: [{ id: "x", data: { start: 5 } }],
    });

    stop();
    timeline.moveItem("x", { start: 6 });
    expect(listener).toHaveBeenCalledOnce();
  });
});

describe("playbackFeature", () => {
  it("plays at whole frames, however short the time passed", () => {
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), playback: playbackFeature }),
      tracks: [],
      items: [],
      timeAdapter: createFrameAdapter({ frameRate: { numerator: 30_000, denominator: 1_001 } }),
    });
    timeline.seek(0);
    timeline.play();
    const seen = new Set<number | null>();
    for (let tick = 0; tick < 600; tick += 1) {
      timeline.advance(1_000 / 600);
      seen.add(timeline.getCursor());
    }

    expect(timeline.getCursor()).toBe(30);
    expect([...seen]).toEqual(Array.from({ length: 31 }, (_, frame) => frame));

    timeline.seek(100);
    timeline.advance(10);
    expect(timeline.getCursor()).toBe(100);
  });
});
