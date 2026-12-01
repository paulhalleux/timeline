import {
  type ContentChange,
  defineTimelineFeature,
  isSameValue,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import { type ContentOptions, getContentModel, getItemExtent } from "../content/content.ts";
import {
  getVisibleItems,
  getVisibleTracks,
  visibilityFeature,
  type VisibilityOptions,
} from "../visibility/visibility.ts";

/** What keys act on. */
export interface FocusTarget {
  readonly kind: "track" | "item";
  readonly id: string;
}

/** State {@link focusFeature} keeps. */
export interface FocusState {
  /** What keys act on; `null` for nothing. */
  readonly focused: FocusTarget | null;
}

/**
 * Where to move the focus: to the track or the item before or after, through time (`"previous"`,
 * `"next"`) or tracks (`"up"`, `"down"`); to the ends of a track or of tracks (`"first"`, `"last"`); from
 * an item to its track (`"out"`).
 */
export type FocusMove = "previous" | "next" | "up" | "down" | "first" | "last" | "out";

/** Members {@link focusFeature} adds to a timeline. */
export interface FocusApi {
  /**
   * @returns What keys act on; `undefined` when it is nothing, or nothing shown.
   */
  getFocused(): FocusTarget | undefined;
  /**
   * @param target - What keys act on; `null` for nothing.
   */
  setFocused(target: FocusTarget | null): void;
  /**
   * Moves the focus.
   *
   * @param move - Where to.
   * @returns What is focused now, if anything.
   * @remarks Items are gone through in the order they start, so those covered by others, and those out
   * of sight, are reached as any.
   */
  moveFocus(move: FocusMove): FocusTarget | undefined;
}

/** What the focus is read from. */
type FocusTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  FocusState,
  ContentOptions & VisibilityOptions
>;

/**
 * @param timeline - A timeline.
 * @param trackId - Track id.
 * @returns The items it shows, in the order they start.
 */
const getItemsInTime = (timeline: FocusTimeline, trackId: string): readonly TimelineItem[] =>
  (getVisibleItems(timeline).get(trackId) ?? [])
    .map((item) => ({ item, ...getItemExtent(timeline, item) }))
    .toSorted((left, right) => left.start - right.start || left.end - right.end)
    .map(({ item }) => item);

/**
 * @param timeline - A timeline.
 * @param target - What was focused.
 * @returns It, with its track, when both are shown.
 */
const findTarget = (
  timeline: FocusTimeline,
  target: FocusTarget | null,
): { readonly target: FocusTarget; readonly trackId: string } | undefined => {
  if (target === null) return undefined;

  const item =
    target.kind === "item" ? getContentModel(timeline).itemsById.get(target.id) : undefined;
  const trackId = target.kind === "track" ? target.id : item?.trackId;
  if (trackId === undefined) return undefined;
  if (!getVisibleTracks(timeline).some(({ id }) => id === trackId)) return undefined;

  const isShown =
    item === undefined || (getVisibleItems(timeline).get(trackId) ?? []).includes(item);

  return isShown ? { target, trackId } : undefined;
};

/**
 * @param track - A track, if any.
 * @returns It, as a target.
 */
const toTrackTarget = (track: TimelineTrack | undefined): FocusTarget | undefined =>
  track === undefined ? undefined : { kind: "track", id: track.id };

/**
 * @param item - An item, if any.
 * @returns It, as a target.
 */
const toItemTarget = (item: TimelineItem | undefined): FocusTarget | undefined =>
  item === undefined ? undefined : { kind: "item", id: item.id };

/**
 * Finds where a move leads.
 *
 * @param timeline - A timeline.
 * @param move - The move.
 * @returns What to focus; `undefined` to leave the focus where it is.
 */
const findMove = (timeline: FocusTimeline, move: FocusMove): FocusTarget | undefined => {
  const tracks = getVisibleTracks(timeline);
  const found = findTarget(timeline, timeline.getFeatureState("focused"));
  if (found === undefined) return toTrackTarget(move === "last" ? tracks.at(-1) : tracks[0]);

  const { target, trackId } = found;
  const row = tracks.findIndex(({ id }) => id === trackId);

  if (target.kind === "track") {
    switch (move) {
      case "up":
        return toTrackTarget(tracks[Math.max(0, row - 1)]);
      case "down":
        return toTrackTarget(tracks[row + 1]);
      case "first":
        return toTrackTarget(tracks[0]);
      case "last":
        return toTrackTarget(tracks.at(-1));
      case "next":
        return toItemTarget(getItemsInTime(timeline, trackId)[0]);
      case "previous":
      case "out":
        return undefined;
    }
  }

  const items = getItemsInTime(timeline, trackId);
  const index = items.findIndex(({ id }) => id === target.id);

  switch (move) {
    case "next":
      return toItemTarget(items[index + 1]);
    case "previous":
      return index === 0 ? { kind: "track", id: trackId } : toItemTarget(items[index - 1]);
    case "first":
      return toItemTarget(items[0]);
    case "last":
      return toItemTarget(items.at(-1));
    case "out":
      return { kind: "track", id: trackId };
    case "up":
    case "down": {
      const step = move === "up" ? -1 : 1;
      const item = items[index];
      const time = item === undefined ? 0 : getItemExtent(timeline, item).start;

      // The nearest item, in time, of the next track that has some.
      for (let next = tracks[row + step], at = row; next !== undefined; next = tracks[at + step]) {
        at += step;
        const nearest = getItemsInTime(timeline, next.id)
          .map((candidate) => ({
            candidate,
            distance: Math.abs(getItemExtent(timeline, candidate).start - time),
          }))
          .toSorted((left, right) => left.distance - right.distance)[0];
        if (nearest !== undefined) return toItemTarget(nearest.candidate);
      }

      return undefined;
    }
  }
};

/**
 * Forgets what no longer exists.
 *
 * @param focused - What is focused.
 * @param change - A change of content.
 * @returns It, unless the change removed it.
 */
const forgetRemoved = (
  focused: FocusTarget | null,
  { previous, current }: ContentChange,
): FocusTarget | null => {
  if (focused === null) return null;

  const key = focused.kind === "track" ? "tracksById" : "itemsById";

  return previous[key].has(focused.id) && !current[key].has(focused.id) ? null : focused;
};

/**
 * Focus: what keys act on, by identity.
 *
 * @remarks It is not the focus of the document, which stays on what draws the timeline: what is focused
 * may be out of sight, and its element not exist.
 */
export const focusFeature: TimelineFeature<{
  readonly state: FocusState;
  readonly api: FocusApi;
}> = defineTimelineFeature({
  name: "focus",
  dependencies: [visibilityFeature],
  state: {
    focused: {
      initial: (): FocusTarget | null => null,
      scope: "session",
      isEqual: isSameValue,
      reconcile: forgetRemoved,
    },
  },
  createTimeline: (timeline): FocusApi => {
    const getFocused = (): FocusTarget | undefined =>
      findTarget(timeline, timeline.getFeatureState("focused"))?.target;

    return {
      getFocused,
      setFocused: (target) => timeline.setState("focused", target),
      moveFocus: (move) => {
        const target = findMove(timeline, move);
        if (target !== undefined) timeline.setState("focused", target);

        return getFocused();
      },
    };
  },
});
