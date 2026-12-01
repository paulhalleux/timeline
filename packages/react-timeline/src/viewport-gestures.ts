import type { TimeRange, TimeScale } from "@timeline/core";

/** What gestures act on: any timeline with a viewport. */
export interface GestureTimeline {
  getTimeScale(): TimeScale | undefined;
  getRange(): TimeRange;
  zoomBy(factor: number, anchor?: number): void;
  panBy(delta: number): void;
  batch<Result>(change: () => Result): Result;
}

/** A press of the plot that moved nothing. */
export interface PlotPress {
  /** Time pressed. */
  readonly time: number;
  /** How far it is from the top of the first row, in pixels. */
  readonly top: number;
  readonly event: PointerEvent;
}

/** Options of {@link attachViewportGestures}. */
export interface GestureOptions {
  /** Width of what is before the plot, such as headers, in pixels. */
  readonly insetLeft: number;
  /** Height of what is above the rows, such as an axis, in pixels. */
  readonly insetTop: number;
  /**
   * @param press - A press of the plot, on an item or not, that moved nothing.
   */
  onPress?(press: PlotPress): void;
}

/** How far a pointer moves before it drags, in pixels. */
const DRAG_THRESHOLD = 4;
/** How much a pixel of wheel zooms. */
const WHEEL_ZOOM = 0.0015;
/** Pixels of a line, for wheels that count lines. */
const LINE_HEIGHT = 16;
/** Most a wheel zooms at once: mice give steps much larger than trackpads do. */
const MAX_WHEEL_ZOOM = 1.35;

/**
 * Pans and zooms a timeline with the wheel, the pointer and touches of an element.
 *
 * @param element - The element scrolling rows.
 * @param timeline - The timeline.
 * @param getOptions - Gives the options, read when a gesture needs them.
 * @returns A function that stops.
 * @remarks Wheels scroll rows and the page as they do, but: those with Ctrl or Cmd held, and pinches of
 * trackpads, zoom around the pointer; horizontal ones, and those with Shift held, pan.
 */
export const attachViewportGestures = (
  element: HTMLElement,
  timeline: GestureTimeline,
  getOptions: () => GestureOptions,
): (() => void) => {
  const getX = (clientX: number): number =>
    clientX - element.getBoundingClientRect().left - element.clientLeft - getOptions().insetLeft;
  const getTop = (clientY: number): number =>
    clientY -
    element.getBoundingClientRect().top -
    element.clientTop -
    getOptions().insetTop +
    element.scrollTop;

  const panByPixels = (pixels: number): void => {
    const scale = timeline.getTimeScale();
    if (scale !== undefined) timeline.panBy(scale.toTime(pixels) - scale.toTime(0));
  };

  const onWheel = (event: WheelEvent): void => {
    const scale = timeline.getTimeScale();
    const x = getX(event.clientX);
    if (scale === undefined || x < 0) return;

    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1;

    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const factor = Math.exp(event.deltaY * unit * WHEEL_ZOOM * (event.ctrlKey ? 4 : 1));
      const limited = Math.min(MAX_WHEEL_ZOOM, Math.max(1 / MAX_WHEEL_ZOOM, factor));
      timeline.zoomBy(limited, scale.toTime(x));
      return;
    }

    const horizontal = event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
    if (Math.abs(horizontal) > Math.abs(event.shiftKey ? 0 : event.deltaY)) {
      event.preventDefault();
      panByPixels(horizontal * unit);
    }
  };

  // Pointers down on the plot, with where they were last.
  const pointers = new Map<number, { readonly x: number; readonly y: number }>();
  let press: { readonly x: number; readonly y: number; readonly id: number } | undefined;
  let dragging = false;

  const onPointerDown = (event: PointerEvent): void => {
    const isPlot = getX(event.clientX) >= 0 && getTop(event.clientY) >= element.scrollTop;
    if (!isPlot || (event.pointerType === "mouse" && event.button !== 0)) return;

    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    press = pointers.size === 1 ? { ...point, id: event.pointerId } : undefined;
    dragging = pointers.size > 1;
  };

  const onPointerMove = (event: PointerEvent): void => {
    const previous = pointers.get(event.pointerId);
    if (previous === undefined) return;

    const isFar = press !== undefined && Math.abs(event.clientX - press.x) > DRAG_THRESHOLD;
    if (!dragging && !isFar) return;

    if (!dragging) {
      dragging = true;
      // Captured only now, so that a press that moves nothing reaches what it is on.
      element.setPointerCapture(event.pointerId);
      element.dataset["timelineDragging"] = "";
    }

    const [other] = [...pointers].filter(([id]) => id !== event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (other === undefined) {
      panByPixels(previous.x - event.clientX);
      return;
    }

    // Two pointers: what is under each stays under it.
    const scale = timeline.getTimeScale();
    if (scale === undefined) return;

    const fixed = getX(other[1].x);
    const before = Math.abs(getX(previous.x) - fixed);
    const after = Math.abs(getX(event.clientX) - fixed);
    if (before > 0 && after > 0) timeline.zoomBy(before / after, scale.toTime(fixed));
  };

  const onPointerEnd = (event: PointerEvent): void => {
    if (!pointers.delete(event.pointerId)) return;

    const scale = timeline.getTimeScale();
    if (event.type === "pointerup" && press?.id === event.pointerId && !dragging && scale) {
      getOptions().onPress?.({
        time: scale.toTime(getX(event.clientX)),
        top: getTop(event.clientY),
        event,
      });
    }

    if (pointers.size > 0) return;

    press = undefined;
    dragging = false;
    delete element.dataset["timelineDragging"];
  };

  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerEnd);
  element.addEventListener("pointercancel", onPointerEnd);
  // Touches scroll rows; the rest is for gestures.
  element.style.touchAction = "pan-y";

  return () => {
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", onPointerEnd);
    element.removeEventListener("pointercancel", onPointerEnd);
  };
};
