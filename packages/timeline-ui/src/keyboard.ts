import type { KeyboardEvent } from "react";

import type { FocusMove } from "@timeline/core";

import type { DrawnTimeline } from "./types.ts";

/** How much a key zooms. */
const ZOOM = 1.25;

const MOVES: Readonly<Record<string, FocusMove>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "previous",
  ArrowRight: "next",
  Home: "first",
  End: "last",
};

/**
 * Opens or closes the track focused, as arrows do in a tree.
 *
 * @param timeline - The timeline.
 * @param key - The arrow pressed.
 * @returns Whether it did.
 */
const toggleFocusedTrack = (timeline: DrawnTimeline, key: string): boolean => {
  const focused = timeline.getFocused();
  if (focused?.kind !== "track") return false;

  const { open } = timeline.getTrackOutline(focused.id);
  const isToggle =
    (key === "ArrowRight" && open === false) || (key === "ArrowLeft" && open === true);
  if (isToggle) timeline.setTrackOpen(focused.id, key === "ArrowRight");

  return isToggle;
};

/** How much a key resizes a track, in pixels. */
const RESIZE_STEP = 8;

/**
 * Resizes the track focused, with Alt and the arrows; Alt and Backspace gives its height back.
 *
 * @param timeline - The timeline.
 * @param key - The key pressed.
 * @returns Whether it did.
 */
const resizeFocusedTrack = (timeline: DrawnTimeline, key: string): boolean => {
  const focused = timeline.getFocused();
  const row = focused?.kind === "track" ? timeline.getTrackRow(focused.id) : undefined;
  if (row === undefined || !timeline.canResizeTrack(row.track.id)) return false;

  switch (key) {
    case "ArrowUp":
      timeline.resizeTrack(row.track.id, Math.max(0, row.baseHeight - RESIZE_STEP));
      return true;
    case "ArrowDown":
      timeline.resizeTrack(row.track.id, row.baseHeight + RESIZE_STEP);
      return true;
    case "Backspace":
      timeline.resizeTrack(row.track.id, undefined);
      return true;
    default:
      return false;
  }
};

/**
 * Selects what is focused.
 *
 * @param timeline - The timeline.
 * @param additive - Whether the rest stays selected.
 */
const selectFocused = (timeline: DrawnTimeline, additive: boolean): void => {
  const focused = timeline.getFocused();
  if (focused === undefined) return;

  if (focused.kind === "item") timeline.selectItem(focused.id, { additive });
  else timeline.selectTrack(focused.id, { additive });
};

/**
 * Shows what is focused.
 *
 * @param timeline - The timeline.
 */
const revealFocused = (timeline: DrawnTimeline): void => {
  const focused = timeline.getFocused();
  if (focused === undefined) return;

  if (focused.kind === "item") timeline.revealItem(focused.id);
  else timeline.scrollToTrack(focused.id);
};

/** How a key moves what is focused, in time and in tracks. */
const NUDGES: Readonly<Record<string, { readonly steps: number; readonly rows: number }>> = {
  ArrowLeft: { steps: -1, rows: 0 },
  ArrowRight: { steps: 1, rows: 0 },
  ArrowUp: { steps: 0, rows: -1 },
  ArrowDown: { steps: 0, rows: 1 },
};

/** Least distance a key moves what is focused by, in pixels. */
const NUDGE_SPACING = 6;

/**
 * Moves the item focused, with Shift and the arrows, as a pointer dragging it would; with Alt, its end.
 *
 * @param timeline - The timeline.
 * @param event - The key pressed.
 * @returns Whether it did.
 */
const nudgeFocused = (
  timeline: DrawnTimeline,
  { key, altKey }: Pick<KeyboardEvent, "key" | "altKey">,
): boolean => {
  const focused = timeline.getFocused();
  const nudge = NUDGES[key];
  const scale = timeline.getTimeScale();
  const item = focused?.kind === "item" ? timeline.getShownItem(focused.id) : undefined;
  if (item === undefined || nudge === undefined || scale === undefined) return false;

  const { rows } = timeline.getLayoutModel();
  const row = timeline.getTrackRow(item.trackId);
  const placed = row?.items.find(({ id }) => id === item.id);
  const gesture = timeline.grabItem(item.id, altKey ? "end" : "body", 0);
  if (row === undefined || placed === undefined || gesture === undefined) return false;

  // A step that people see, of the ticks that are drawn.
  const least = scale.toTime(NUDGE_SPACING) - scale.toTime(0);
  const [first, second] = timeline.getTicks(NUDGE_SPACING * 4);
  const step = first && second ? Math.max(least, second.time - first.time) : least;

  gesture.update({
    time: nudge.steps * step,
    trackId: rows[row.index + nudge.rows]?.track.id,
    free: true,
  });
  // A key held down is one step back.
  gesture.end({ mergeKey: `nudge:${item.id}:${altKey ? "end" : "body"}` });
  timeline.revealItem(item.id);

  return true;
};

/**
 * Acts on a key pressed.
 *
 * @param timeline - The timeline.
 * @param event - The key.
 * @returns Whether it did.
 */
const act = (timeline: DrawnTimeline, event: KeyboardEvent): boolean => {
  const { key, ctrlKey, metaKey, altKey } = event;
  if (event.shiftKey && nudgeFocused(timeline, event)) return true;
  if (altKey) return resizeFocusedTrack(timeline, key);

  if (key === " " || key === "Enter") {
    selectFocused(timeline, ctrlKey || metaKey);
    return true;
  }
  // The browser's own shortcuts, such as those zooming the page.
  if (ctrlKey || metaKey) return false;

  if (toggleFocusedTrack(timeline, key)) return true;

  const move = MOVES[key];
  if (move !== undefined) {
    timeline.moveFocus(move);
    revealFocused(timeline);
    return true;
  }

  switch (key) {
    case "+":
    case "=":
      timeline.zoomBy(1 / ZOOM);
      return true;
    case "-":
      timeline.zoomBy(ZOOM);
      return true;
    case "0":
      timeline.fitToContent();
      return true;
    case "f": {
      const { items } = timeline.getSelection();
      timeline.zoomToItems(items);
      return items.length > 0;
    }
    case "Escape":
      timeline.clearSelection();
      return true;
    default:
      return false;
  }
};

/**
 * Acts on a key pressed on a view.
 *
 * @param timeline - The timeline.
 * @param event - The key: kept from the browser when it did something.
 */
export const handleKey = (timeline: DrawnTimeline, event: KeyboardEvent): void => {
  // What has its own keys, such as a button of a header.
  if (event.target !== event.currentTarget || event.defaultPrevented) return;
  if (act(timeline, event)) event.preventDefault();
};
