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

/** What follows a pointer that drags something of the plot, instead of panning. */
export interface PlotDrag {
  /**
   * @param point - Where the pointer is.
   */
  update(point: PlotPress): void;
  /** The pointer let go. */
  end(): void;
  /** The drag was given up, as with Escape. */
  cancel(): void;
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
  /**
   * @param press - Where a pointer was pressed, that now moves.
   * @returns What it drags; `undefined` to pan.
   */
  getDrag?(press: PlotPress): PlotDrag | undefined;
}

/** How far a pointer moves before it drags, in pixels. */
const DRAG_THRESHOLD = 4;
/** How much a pixel of wheel zooms. */
const WHEEL_ZOOM = 0.0015;
/** Pixels of a line, for wheels that count lines. */
const LINE_HEIGHT = 16;
/** How near an edge of the plot what is dragged pans or scrolls it, in pixels. */
const EDGE_SIZE = 28;
/** How fast it does at most, in pixels a frame. */
const EDGE_SPEED = 14;
/** Most a wheel zooms at once: mice give steps much larger than trackpads do. */
const MAX_WHEEL_ZOOM = 1.35;

/**
 * @param place - A place in the plot, along one of its sides.
 * @param size - Length of that side.
 * @returns How strongly what is held there pulls past an edge, from -1 to 1.
 */
const getPull = (place: number, size: number): number => {
  if (place < EDGE_SIZE) return Math.max(-1, (place - EDGE_SIZE) / EDGE_SIZE);
  if (place > size - EDGE_SIZE) return Math.min(1, (place - size + EDGE_SIZE) / EDGE_SIZE);

  return 0;
};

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

  /** Reads where a pointer is on the plot. */
  const readPress = (event: PointerEvent): PlotPress | undefined => {
    const scale = timeline.getTimeScale();

    return scale === undefined
      ? undefined
      : { time: scale.toTime(getX(event.clientX)), top: getTop(event.clientY), event };
  };

  // Pointers down on the plot, with where they were last.
  const pointers = new Map<number, { readonly x: number; readonly y: number }>();
  let press: { readonly start: PlotPress; readonly id: number } | undefined;
  let dragging = false;
  // What the pointer drags, if it is not the plot itself.
  let drag: { readonly target: PlotDrag; last: PointerEvent } | undefined;
  let frame = 0;

  const updateDrag = (): void => {
    const point = drag === undefined ? undefined : readPress(drag.last);
    if (point !== undefined) drag?.target.update(point);
  };

  /** Pans and scrolls while something is held near an edge. */
  const pullEdges = (): void => {
    if (drag === undefined) return;

    const { insetLeft, insetTop } = getOptions();
    const { clientX, clientY } = drag.last;
    const across = getPull(getX(clientX), element.clientWidth - insetLeft);
    const down = getPull(getTop(clientY) - element.scrollTop, element.clientHeight - insetTop);

    if (across !== 0) panByPixels(across * EDGE_SPEED);
    if (down !== 0) element.scrollTop += down * EDGE_SPEED;
    if (across !== 0 || down !== 0) updateDrag();
    frame = requestAnimationFrame(pullEdges);
  };

  const finishDrag = (isDone: boolean): void => {
    const ended = drag?.target;
    drag = undefined;
    cancelAnimationFrame(frame);
    if (isDone) ended?.end();
    else ended?.cancel();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || drag === undefined) return;

    event.preventDefault();
    event.stopPropagation();
    finishDrag(false);
  };

  const onPointerDown = (event: PointerEvent): void => {
    const isPlot = getX(event.clientX) >= 0 && getTop(event.clientY) >= element.scrollTop;
    const start = readPress(event);
    if (!isPlot || start === undefined || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    press = pointers.size === 1 ? { start, id: event.pointerId } : undefined;
    dragging = pointers.size > 1;
    // A second pointer zooms: what the first dragged is left where it was.
    if (dragging) finishDrag(false);
  };

  /** Starts dragging what was pressed, or the plot, once the pointer moved far enough. */
  const startDragging = (event: PointerEvent): void => {
    if (press === undefined) return;

    const { clientX, clientY } = press.start.event;
    const across = Math.abs(event.clientX - clientX);
    if (Math.max(across, Math.abs(event.clientY - clientY)) <= DRAG_THRESHOLD) return;

    const target = getOptions().getDrag?.(press.start);
    if (target === undefined && across <= DRAG_THRESHOLD) return;

    dragging = true;
    // Captured only now, so that a press that moves nothing reaches what it is on.
    element.setPointerCapture(event.pointerId);
    element.dataset["timelineDragging"] = target === undefined ? "plot" : "item";
    if (target === undefined) return;

    drag = { target, last: event };
    frame = requestAnimationFrame(pullEdges);
  };

  const onPointerMove = (event: PointerEvent): void => {
    const previous = pointers.get(event.pointerId);
    if (previous === undefined) return;

    if (!dragging) startDragging(event);
    if (!dragging) return;

    const [other] = [...pointers].filter(([id]) => id !== event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (drag !== undefined) {
      drag.last = event;
      updateDrag();
      return;
    }

    if (other === undefined) {
      // What was dragged was given up: the pointer drags nothing until it is pressed again.
      if (element.dataset["timelineDragging"] === "plot") panByPixels(previous.x - event.clientX);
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

    const isDone = event.type === "pointerup";
    if (drag !== undefined) finishDrag(isDone);
    else if (isDone && press?.id === event.pointerId && !dragging) {
      const point = readPress(event);
      if (point !== undefined) getOptions().onPress?.(point);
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
  window.addEventListener("keydown", onKeyDown, { capture: true });
  // Touches scroll rows; the rest is for gestures.
  element.style.touchAction = "pan-y";

  return () => {
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", onPointerEnd);
    element.removeEventListener("pointercancel", onPointerEnd);
    window.removeEventListener("keydown", onKeyDown, { capture: true });
    finishDrag(false);
  };
};
