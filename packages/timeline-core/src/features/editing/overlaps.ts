import type { Diagnostic, TimelineCore, TimelineItem, TimelineTrack } from "../../core/index.ts";
import { type ContentOptions, getItemExtent } from "../content/content.ts";
import { type EditConstraint, EDITING_CODES } from "./types.ts";

/** Which overlaps {@link limitOverlaps} refuses. */
export interface OverlapLimit {
  /** Most items at once on a track; 1, and so no overlap, by default. */
  readonly capacity?: number | ((track: TimelineTrack) => number);
  /**
   * @param item - An item.
   * @returns Whether it counts; every item does without it.
   */
  readonly includes?: (item: TimelineItem) => boolean;
}

/** What overlaps are read from. */
type OverlapTimeline = TimelineCore<TimelineTrack, TimelineItem, object, ContentOptions>;

/**
 * Creates a constraint on how many items of a track may take the same time.
 *
 * @param limit - How many, and which items count.
 * @returns The constraint. Overlaps among items an update does not change are not its business.
 *
 * @example
 * ```ts
 * constraints: {
 *   capacity: limitOverlaps({ includes: ({ type }) => type !== "maintenance" }),
 * }
 * ```
 */
export const limitOverlaps = ({
  capacity = 1,
  includes = () => true,
}: OverlapLimit = {}): EditConstraint<OverlapTimeline> => ({
  check: ({ reader, items }, timeline) =>
    items.filter(includes).flatMap((item): readonly Diagnostic[] => {
      const track = reader.getTrack(item.trackId);
      if (track === undefined) return [];

      const { start, end } = getItemExtent(timeline, item);
      const others = reader
        .getTrackItems(item.trackId)
        .filter((other) => other.id !== item.id && includes(other))
        .map((other) => getItemExtent(timeline, other))
        .filter((other) => other.start < end && start < other.end);
      // Most at once are found where one of them starts, or where the item does.
      const most = Math.max(
        0,
        ...[start, ...others.map((other) => Math.max(start, other.start))].map(
          (time) => others.filter((other) => other.start <= time && time < other.end).length,
        ),
      );
      const allowed = typeof capacity === "function" ? capacity(track) : capacity;

      return most + 1 <= allowed
        ? []
        : [
            {
              code: EDITING_CODES.TOO_MANY_OVERLAPS,
              message: `Track "${track.id}" holds at most ${allowed} at once.`,
              severity: "error",
              item: item.id,
              track: track.id,
            },
          ];
    }),
});
