import type { ResolvedExtent, TemporalExtent, TimeRange } from "./records.ts";

/**
 * @param extent - An extent.
 * @returns What breaks the invariants of extents, if anything: finite times, and an end that is not
 * before the start.
 */
export const describeInvalidExtent = (extent: TemporalExtent): string | undefined => {
  const start = extent.kind === "point" ? extent.time : extent.start;
  const end = extent.kind === "interval" ? extent.end : start;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "is not finite";

  return end < start ? "ends before it starts" : undefined;
};

/**
 * Gives an extent both its bounds.
 *
 * @param extent - An extent.
 * @param openEnd - How far it is known to extend, when it is open.
 * @returns The extent: an open one ends at `openEnd`, or at its start when that is unknown or earlier.
 */
export const resolveExtent = (
  extent: TemporalExtent,
  openEnd: number | undefined,
): ResolvedExtent => {
  if (extent.kind === "interval") return extent;
  if (extent.kind === "point") return { kind: "point", start: extent.time, end: extent.time };

  const { start } = extent;
  return { kind: "open", start, end: Math.max(start, openEnd ?? start) };
};

/**
 * @param extents - Extents.
 * @returns The smallest extent covering them all; `undefined` when there is none. It may be empty,
 * as of a single point.
 */
export const coverExtents = (
  extents: Iterable<Pick<ResolvedExtent, "start" | "end">>,
): TimeRange | undefined => {
  let start = Infinity;
  let end = -Infinity;
  for (const extent of extents) {
    start = Math.min(start, extent.start);
    end = Math.max(end, extent.end);
  }

  return start <= end ? { start, end } : undefined;
};
