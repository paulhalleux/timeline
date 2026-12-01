import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTimeScale } from "@timeline/core";

import { attachViewportGestures, type GestureOptions, type PlotDrag } from "../src/index.ts";

/** A plot of 1000 by 200 pixels showing 1000 units, below an axis and beside headers. */
const createPlot = (options: Partial<GestureOptions> = {}) => {
  const element = document.createElement("div");
  document.body.append(element);
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1_100, 220));
  Object.defineProperty(element, "clientWidth", { value: 1_100 });
  Object.defineProperty(element, "clientHeight", { value: 220 });
  element.setPointerCapture = vi.fn();

  const timeline = {
    getTimeScale: () => createTimeScale({ start: 0, end: 1_000 }, 1_000),
    getRange: () => ({ start: 0, end: 1_000 }),
    zoomBy: vi.fn<(factor: number, anchor?: number) => void>(),
    panBy: vi.fn<(delta: number) => void>(),
    batch: <Result>(change: () => Result): Result => change(),
  };
  const detach = attachViewportGestures(element, timeline, () => ({
    insetLeft: 100,
    insetTop: 20,
    ...options,
  }));
  const point = (type: string, clientX: number, clientY = 100, pointerId = 1): void => {
    element.dispatchEvent(
      new PointerEvent(type, { clientX, clientY, pointerId, button: 0, bubbles: true }),
    );
  };

  return { element, timeline, detach, point };
};

const createDrag = () => {
  const drag = { update: vi.fn(), end: vi.fn(), cancel: vi.fn() } satisfies PlotDrag;

  return { drag, getDrag: vi.fn(() => drag) };
};

/** A turn of the wheel at 350 pixels: the environment's own events have no place, nor keys. */
const createWheel = (
  deltas: { readonly deltaX?: number; readonly deltaY?: number },
  init: MouseEventInit = {},
): MouseEvent =>
  Object.assign(new MouseEvent("wheel", { clientX: 350, cancelable: true, ...init }), {
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    ...deltas,
  });

describe("attachViewportGestures", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("tells presses that move nothing, and pans with those that do", () => {
    const onPress = vi.fn<NonNullable<GestureOptions["onPress"]>>();
    const { timeline, point } = createPlot({ onPress });
    point("pointerdown", 300);
    point("pointermove", 302);
    point("pointerup", 302);
    expect(onPress.mock.lastCall?.[0]).toMatchObject({ time: 202, top: 80 });
    expect(timeline.panBy).not.toHaveBeenCalled();

    point("pointerdown", 300);
    point("pointermove", 340);
    point("pointerup", 340);
    expect(timeline.panBy.mock.calls).toEqual([[-40]]);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("leaves presses out of the plot alone", () => {
    const onPress = vi.fn();
    const { point } = createPlot({ onPress });
    point("pointerdown", 50);
    point("pointerup", 50);
    point("pointerdown", 300, 10);
    point("pointerup", 300, 10);

    expect(onPress).not.toHaveBeenCalled();
  });

  it("drags what is pressed, in any direction, instead of panning", () => {
    const { drag, getDrag } = createDrag();
    const { timeline, point } = createPlot({ getDrag });
    point("pointerdown", 300);
    point("pointermove", 301, 140);
    point("pointermove", 330, 150);
    point("pointerup", 330, 150);

    expect(getDrag).toHaveBeenCalledOnce();
    expect(drag.update.mock.lastCall?.[0]).toMatchObject({ time: 230, top: 130 });
    expect(drag.end).toHaveBeenCalledOnce();
    expect(timeline.panBy).not.toHaveBeenCalled();
  });

  it("gives up a drag with Escape, and drags nothing more until pressed again", () => {
    const { drag, getDrag } = createDrag();
    const { timeline, point } = createPlot({ getDrag });
    point("pointerdown", 300);
    point("pointermove", 330);
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    window.dispatchEvent(event);
    point("pointermove", 360);
    point("pointerup", 360);

    expect(event.defaultPrevented).toBe(true);
    expect(drag.cancel).toHaveBeenCalledOnce();
    expect(drag.end).not.toHaveBeenCalled();
    expect(timeline.panBy).not.toHaveBeenCalled();
  });

  it.each(["pointercancel", "second pointer", "detach"])("gives up a drag on %s", (cause) => {
    const { drag, getDrag } = createDrag();
    const { point, detach } = createPlot({ getDrag });
    point("pointerdown", 300);
    point("pointermove", 330);
    if (cause === "pointercancel") point("pointercancel", 330);
    else if (cause === "detach") detach();
    else point("pointerdown", 500, 100, 2);

    expect(drag.cancel).toHaveBeenCalledOnce();
    expect(drag.end).not.toHaveBeenCalled();
  });

  it("pans and scrolls while something is held near an edge", () => {
    const { drag, getDrag } = createDrag();
    const { element, timeline, point } = createPlot({ getDrag });
    point("pointerdown", 600);
    point("pointermove", 1_095, 215);
    drag.update.mockClear();
    vi.advanceTimersByTime(100);
    expect(timeline.panBy.mock.lastCall?.[0]).toBeGreaterThan(0);
    expect(element.scrollTop).toBeGreaterThan(0);
    expect(drag.update).toHaveBeenCalled();

    point("pointerup", 1_095, 215);
    timeline.panBy.mockClear();
    vi.advanceTimersByTime(100);
    expect(timeline.panBy).not.toHaveBeenCalled();
  });

  it("zooms with two pointers, around the one that stays", () => {
    const { timeline, point } = createPlot();
    point("pointerdown", 300);
    point("pointerdown", 500, 100, 2);
    point("pointermove", 700, 100, 2);

    expect(timeline.zoomBy.mock.calls).toEqual([[0.5, 200]]);
  });

  it("zooms with the wheel and Ctrl around the pointer, and pans with a horizontal one", () => {
    const { element, timeline } = createPlot();
    const zoom = createWheel({ deltaY: -10 }, { ctrlKey: true });
    element.dispatchEvent(zoom);
    expect(timeline.zoomBy.mock.lastCall?.[0]).toBeLessThan(1);
    expect(timeline.zoomBy.mock.lastCall?.[1]).toBe(250);
    expect(zoom.defaultPrevented).toBe(true);

    element.dispatchEvent(createWheel({ deltaX: 25 }));
    expect(timeline.panBy.mock.lastCall).toEqual([25]);

    const scroll = createWheel({ deltaY: 25 });
    element.dispatchEvent(scroll);
    expect(scroll.defaultPrevented).toBe(false);
  });
});
