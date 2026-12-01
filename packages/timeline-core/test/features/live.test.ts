import { describe, expect, it, vi } from "vitest";

import {
  type ClockOptions,
  createManualClock,
  createTimeline,
  defineTimelineFeature,
  liveTimelineFeatures,
  type PlaybackDriver,
  playbackFeature,
  standardTimelineFeatures,
  type TickHandler,
  timelineFeatures,
  clockFeature,
} from "../../src/index.ts";

const tracks = [
  { id: "live", type: "track", data: { label: "Live" } },
  { id: "done", type: "track", data: { label: "Done" } },
] as const;
const items = [
  { id: "open", type: "interval", trackId: "live", data: { start: 10 } },
  { id: "closed", type: "interval", trackId: "done", data: { start: 0, end: 30 } },
] as const;

const createLive = (options: ClockOptions & { readonly openEnd?: number } = {}) => {
  const clock = createManualClock(100);
  const timeline = createTimeline({
    features: timelineFeatures({ ...standardTimelineFeatures(), ...liveTimelineFeatures() }),
    tracks,
    items,
    clock,
    initialState: {
      range: { start: 0, end: 100 },
      viewportSize: { width: 100, height: 100 },
    },
    ...options,
  });

  return { timeline, clock };
};

describe("createManualClock", () => {
  it("tells the time it is given, to each listener until it stops", () => {
    const clock = createManualClock(5);
    const listener = vi.fn();
    const stop = clock.subscribe(listener);
    clock.subscribe(listener);
    clock.advance(10);
    expect(clock.now()).toBe(15);
    expect(listener).toHaveBeenCalledTimes(2);

    stop();
    clock.set(1);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe("clockFeature", () => {
  it("tells the current time only while the timeline is active", () => {
    const { timeline, clock } = createLive();
    expect(timeline.getNow()).toBeNull();

    const deactivate = timeline.activate();
    expect(timeline.getNow()).toBe(100);
    clock.set(120);
    expect(timeline.getNow()).toBe(120);

    deactivate();
    clock.set(150);
    expect(timeline.getNow()).toBe(120);
  });

  it("listens once, whatever activates the timeline, and no longer once disposed", () => {
    const stop = vi.fn();
    const subscribe = vi.fn(() => stop);
    const { timeline } = createLive({ clock: { now: () => 1, subscribe } });
    timeline.activate();
    timeline.activate();
    expect(subscribe).toHaveBeenCalledOnce();

    timeline.dispose();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("takes another clock as soon as it is given", () => {
    const { timeline, clock } = createLive();
    const other = createManualClock(500);
    timeline.activate();
    timeline.setOptions((options) => ({ ...options, clock: other }));
    expect(timeline.getNow()).toBe(500);

    clock.set(1);
    expect(timeline.getNow()).toBe(500);
    timeline.setOptions((options) => ({ ...options, clock: undefined }));
    other.set(600);
    expect(timeline.getNow()).toBe(500);
  });

  it("makes ticks and what handles them one change, of no content", () => {
    const onTick = vi.fn<TickHandler["onTick"]>();
    const clock = createManualClock(1);
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        ...liveTimelineFeatures(),
        counted: defineTimelineFeature({
          name: "counted",
          dependencies: [clockFeature],
          contributions: { tickHandlers: { counted: { onTick } } },
        }),
      }),
      tracks,
      items,
      clock,
    });
    timeline.activate();
    timeline.goLive();
    const before = [timeline.getItems(), timeline.getTracks(), timeline.getTrackRow("done")];
    const listener = vi.fn();
    timeline.subscribe(listener);
    clock.set(50);

    expect(listener).toHaveBeenCalledOnce();
    expect(onTick.mock.lastCall?.[0]).toBe(50);
    expect([timeline.getItems(), timeline.getTracks(), timeline.getTrackRow("done")]).toEqual(
      before,
    );
    expect(timeline.getItems()).toBe(before[0]);
    expect(timeline.getTrackRow("done")).toBe(before[2]);
  });

  it("gives independent timelines", () => {
    const { timeline, clock } = createLive();
    const { timeline: other } = createLive();
    timeline.activate();
    other.activate();
    clock.set(300);

    expect([timeline.getNow(), other.getNow()]).toEqual([300, 100]);
  });
});

describe("clockHorizonFeature", () => {
  it("extends open items to the current time, and leaves their extent open", () => {
    const { timeline, clock } = createLive();
    timeline.activate();
    clock.set(130);

    expect(timeline.getResolvedExtent("open")).toEqual({ kind: "open", start: 10, end: 130 });
    expect(timeline.getExtent(items[0])).toEqual({ kind: "open", start: 10 });
  });

  it("lays out again the tracks with open items alone", () => {
    const { timeline, clock } = createLive();
    timeline.activate();
    const done = timeline.getTrackRow("done");
    clock.set(130);

    expect(timeline.getTrackRow("live")?.items[0]?.end).toBe(130);
    expect(timeline.getTrackRow("done")).toBe(done);
  });

  it("leaves it to the application to say how far they were observed", () => {
    const { timeline, clock } = createLive({ openEnd: 60 });
    timeline.activate();
    clock.set(130);

    expect(timeline.getResolvedExtent("open")?.end).toBe(60);
  });
});

describe("clockOverlayFeature", () => {
  it("draws the current time", () => {
    const { timeline, clock } = createLive();
    timeline.activate();
    clock.set(40);

    expect(timeline.getViewOverlays().map(({ key, x }) => [key, x])).toEqual([["now:now", 40]]);
  });
});

describe("followFeature", () => {
  it("keeps the current time in place once asked to", () => {
    const { timeline, clock } = createLive();
    timeline.activate();
    clock.set(110);
    expect(timeline.getRange()).toEqual({ start: 0, end: 100 });

    timeline.goLive();
    expect(timeline.getRange()).toEqual({ start: 30, end: 130 });
    clock.set(150);
    expect(timeline.getRange()).toEqual({ start: 70, end: 170 });
  });

  it.each([
    ["pans", (timeline: ReturnType<typeof createLive>["timeline"]) => timeline.panBy(-5)],
    ["fits the content", (timeline) => timeline.fitToContent()],
    ["reveals an item", (timeline) => timeline.revealItem("closed")],
    ["zooms elsewhere", (timeline) => timeline.zoomTo({ start: 0, end: 10 })],
  ])("stops when someone %s, until asked again", (_, move) => {
    const { timeline, clock } = createLive();
    timeline.activate();
    timeline.goLive();
    move(timeline);
    const range = timeline.getRange();
    expect(timeline.isFollowing()).toBe(false);

    clock.set(400);
    expect(timeline.getRange()).toEqual(range);
    timeline.goLive();
    expect(timeline.getRange().end).toBeGreaterThan(400);
  });

  it("goes on when someone zooms, around the current time", () => {
    const { timeline, clock } = createLive();
    timeline.activate();
    timeline.goLive();
    timeline.zoomBy(0.5, 60);
    expect(timeline.isFollowing()).toBe(true);
    expect(timeline.getRange()).toEqual({ start: 60, end: 110 });

    clock.set(200);
    expect(timeline.getRange()).toEqual({ start: 160, end: 210 });
  });

  it("is proposed to the application owning it, or the range", () => {
    const clock = createManualClock(100);
    const onRangeChange = vi.fn();
    const onFollowingChange = vi.fn();
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), ...liveTimelineFeatures() }),
      tracks,
      items,
      clock,
      state: { range: { start: 0, end: 100 }, following: true },
      onRangeChange,
      onFollowingChange,
    });
    timeline.activate();
    expect(onRangeChange.mock.lastCall).toEqual([{ start: 20, end: 120 }]);
    timeline.panBy(3);

    expect(onFollowingChange.mock.lastCall).toEqual([false]);
    expect(timeline.getRange()).toEqual({ start: 0, end: 100 });
  });

  it("keeps within the limits of the range", () => {
    const { timeline, clock } = createLive();
    timeline.setOptions((options) => ({ ...options, rangeLimits: { max: 120 } }));
    timeline.activate();
    timeline.goLive();
    clock.set(119);

    expect(timeline.getRange()).toEqual({ start: 20, end: 120 });
    expect(timeline.isFollowing()).toBe(true);
  });

  it("leaves the range and the selection alone when data is refreshed", () => {
    const { timeline } = createLive();
    timeline.activate();
    timeline.panBy(7);
    timeline.selectItem("closed");
    timeline.setOptions((options) => ({
      ...options,
      items: [
        { ...items[0], data: { start: 10, end: 90 } },
        { ...items[1] },
        { id: "new", type: "interval", trackId: "live", data: { start: 95 } },
      ],
    }));

    expect(timeline.getRange()).toEqual({ start: 7, end: 107 });
    expect(timeline.isItemSelected("closed")).toBe(true);
  });
});

describe("playbackFeature", () => {
  const createDriver = () => {
    let listener: ((milliseconds: number) => void) | undefined;
    const driver: PlaybackDriver = {
      start: (onElapsed) => {
        listener = onElapsed;

        return () => {
          listener = undefined;
        };
      },
    };

    return {
      driver,
      isRunning: () => listener !== undefined,
      pass: (milliseconds: number) => listener?.(milliseconds),
    };
  };

  const createPlayer = () => {
    const driver = createDriver();
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        playback: playbackFeature,
      }),
      tracks,
      items,
      playbackDriver: driver.driver,
      playbackRange: { start: 0, end: 10_000 },
    });

    return { timeline, ...driver };
  };

  it("moves the cursor as time passes, while it plays and is active", () => {
    const { timeline, isRunning, pass } = createPlayer();
    timeline.play();
    expect(isRunning()).toBe(false);

    const deactivate = timeline.activate();
    pass(500);
    expect(timeline.getCursor()).toBe(500);
    timeline.setPlaybackRate(2);
    pass(500);
    expect(timeline.getCursor()).toBe(1_500);

    timeline.pause();
    expect(isRunning()).toBe(false);
    timeline.togglePlaying();
    expect(isRunning()).toBe(true);
    deactivate();
    expect(isRunning()).toBe(false);
  });

  it("pauses at the end of what can be played, and plays again from its start", () => {
    const { timeline, pass } = createPlayer();
    timeline.activate();
    timeline.seek(9_900);
    timeline.play();
    pass(500);
    expect([timeline.getCursor(), timeline.isPlaying()]).toEqual([10_000, false]);

    timeline.play();
    expect([timeline.getCursor(), timeline.isPlaying()]).toEqual([0, true]);
    timeline.setPlaybackRate(-1);
    pass(100);
    expect([timeline.getCursor(), timeline.isPlaying()]).toEqual([0, false]);
  });

  it("plays a loop again and again, unless it is out of it", () => {
    const { timeline, pass } = createPlayer();
    timeline.activate();
    timeline.setLoop({ start: 1_000, end: 2_000 });
    timeline.seek(1_900);
    timeline.play();
    pass(250);
    expect(timeline.getCursor()).toBe(1_150);
    timeline.setPlaybackRate(-1);
    pass(200);
    expect(timeline.getCursor()).toBe(1_950);

    timeline.seek(5_000);
    pass(100);
    expect(timeline.getCursor()).toBe(4_900);
  });

  it("waits at what limits hold back, and goes on once they let it", () => {
    const { timeline, pass } = createPlayer();
    const observeUntil = (end: number): void =>
      timeline.setOptions((options) => ({
        ...options,
        playbackLimits: { observed: { limit: (time) => Math.min(time, end) } },
      }));
    observeUntil(1_000);
    timeline.activate();
    timeline.seek(4_000);
    expect(timeline.getCursor()).toBe(1_000);

    timeline.seek(900);
    timeline.play();
    pass(500);
    expect([timeline.getCursor(), timeline.isPlaying()]).toEqual([1_000, true]);

    observeUntil(5_000);
    pass(500);
    expect(timeline.getCursor()).toBe(1_500);
  });

  it("plays from where it was just asked to be, before the application owning the cursor answers", () => {
    const onCursorChange = vi.fn();
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), playback: playbackFeature }),
      tracks,
      items,
      state: { cursor: null },
      onCursorChange,
    });
    timeline.batch(() => {
      timeline.seek(300);
      timeline.play();
      timeline.advance(50);
    });

    expect(onCursorChange.mock.calls).toEqual([[350]]);
  });

  it("only tells that it plays to what moves the cursor itself", () => {
    const onPlayingChange = vi.fn();
    const timeline = createTimeline({
      features: timelineFeatures({ ...standardTimelineFeatures(), playback: playbackFeature }),
      tracks,
      items,
      state: { cursor: 40 },
      onPlayingChange,
    });
    timeline.activate();
    timeline.play();

    expect(onPlayingChange.mock.calls).toEqual([[true]]);
    expect(timeline.getCursor()).toBe(40);
  });

  it("stays on what it replays while live data and the current time move on", () => {
    const clock = createManualClock(5_000);
    const { driver, pass } = createDriver();
    const timeline = createTimeline({
      features: timelineFeatures({
        ...standardTimelineFeatures(),
        ...liveTimelineFeatures(),
        playback: playbackFeature,
      }),
      tracks,
      items,
      clock,
      playbackDriver: driver,
      initialState: { range: { start: 0, end: 1_000 } },
    });
    timeline.activate();
    timeline.seek(200);
    timeline.play();
    clock.set(6_000);
    pass(100);
    timeline.setOptions((options) => ({ ...options, items: [items[1]] }));

    expect(timeline.getCursor()).toBe(300);
    expect(timeline.getNow()).toBe(6_000);
    expect(timeline.getRange()).toEqual({ start: 0, end: 1_000 });
  });
});
