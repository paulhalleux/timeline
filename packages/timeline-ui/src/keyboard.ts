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

/**
 * Acts on a key pressed.
 *
 * @param timeline - The timeline.
 * @param event - The key.
 * @returns Whether it did.
 */
const act = (timeline: DrawnTimeline, event: KeyboardEvent): boolean => {
  const { key, ctrlKey, metaKey, altKey } = event;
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
