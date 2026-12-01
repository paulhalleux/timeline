import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { animationFrameDriver, createSystemClock } from "../src/index.ts";

describe("createSystemClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells everyone the time with one timer, which runs while someone listens", () => {
    const clock = createSystemClock({ interval: 100, now: () => 42 });
    const listeners = [vi.fn(), vi.fn()];
    const stops = listeners.map((listener) => clock.subscribe(listener));
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(250);
    expect(listeners.map(({ mock }) => mock.calls.length)).toEqual([2, 2]);
    expect(clock.now()).toBe(42);

    for (const stop of stops) stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("animationFrameDriver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells the time passed on each frame, until it is stopped", () => {
    const onElapsed = vi.fn<(milliseconds: number) => void>();
    const stop = animationFrameDriver.start(onElapsed);
    vi.advanceTimersByTime(100);
    const total = onElapsed.mock.calls.reduce((sum, [elapsed]) => sum + elapsed, 0);
    expect(total).toBeGreaterThan(60);
    expect(total).toBeLessThanOrEqual(100);

    stop();
    onElapsed.mockClear();
    vi.advanceTimersByTime(100);
    expect(onElapsed).not.toHaveBeenCalled();
  });
});
