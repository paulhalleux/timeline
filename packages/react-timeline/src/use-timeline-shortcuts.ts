import { useEffect } from "react";

import type { CommandsApi } from "@timeline/core";

/** Where people type: keys are text there. */
const TEXT = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
/** What keys act on by themselves. */
const CONTROL = "button, a[href], summary, [role='button']";

/**
 * Tells whether a key is for what has the focus.
 *
 * @param event - The key pressed.
 * @returns Whether it is.
 */
const isTaken = (event: KeyboardEvent): boolean => {
  const target = event.composedPath()[0];
  if (!(target instanceof Element)) return false;

  const presses = event.key === " " || event.key === "Enter";

  return target.closest(presses ? `${TEXT}, ${CONTROL}` : TEXT) !== null;
};

/**
 * Runs the commands of a timeline by their keys, wherever the focus is in the page but in what takes text.
 *
 * @param timeline - A timeline with commands.
 * @param enabled - Whether keys run them, such as for one timeline of several; they do by default.
 * @remarks What has the focus acts first: a key it keeps runs nothing.
 */
export const useTimelineShortcuts = (
  timeline: Pick<CommandsApi, "handleKey">,
  enabled = true,
): void => {
  useEffect(() => {
    if (!enabled) return undefined;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || isTaken(event)) return;
      if (timeline.handleKey(event)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [timeline, enabled]);
};
