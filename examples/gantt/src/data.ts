import type {
  IntervalData,
  PointData,
  TimelineItem,
  TimelineTrack,
  TrackData,
} from "@timeline/core";

export type Track = TimelineTrack<"track", TrackData>;
export type Interval = TimelineItem<"interval", IntervalData>;
export type Point = TimelineItem<"point", PointData>;

const MINUTE = 60_000;

const track = (id: string, label: string, parentId?: string): Track => ({
  id,
  type: "track",
  data: { label, parentId },
});

const interval = (
  id: string,
  trackId: string,
  label: string,
  start: number,
  end?: number,
): Interval => ({
  id,
  type: "interval",
  trackId,
  data: { label, start: start * MINUTE, end: end === undefined ? undefined : end * MINUTE },
});

const point = (id: string, trackId: string, label: string, time: number): Point => ({
  id,
  type: "point",
  trackId,
  data: { label, time: time * MINUTE },
});

/** How far the execution was observed. */
export const OBSERVED_UNTIL = 46 * MINUTE;

export const tracks: readonly Track[] = [
  track("pipeline", "Release pipeline"),
  track("build", "Build", "pipeline"),
  track("compile", "Compile", "build"),
  track("bundle", "Bundle", "build"),
  track("test", "Test", "pipeline"),
  track("unit", "Unit", "test"),
  track("e2e", "End to end", "test"),
  track("deploy", "Deploy", "pipeline"),
  track("overlap", "Same four items, every policy"),
  track("overlay", "Overlay", "overlap"),
  track("stack", "Stack", "overlap"),
  track("share", "Share, by track", "overlap"),
  track("component", "Share, by component", "overlap"),
  track("cascade", "Cascade", "overlap"),
  track("fixed", "Fixed lanes", "overlap"),
];

const comparison = ["overlay", "stack", "share", "component", "cascade", "fixed"].flatMap((id) => [
  interval(`${id}-a`, id, "A", 0, 20),
  interval(`${id}-b`, id, "B", 7, 28),
  interval(`${id}-c`, id, "C", 15, 23),
  interval(`${id}-d`, id, "D", 30, 40),
]);

export const items: readonly (Interval | Point)[] = [
  interval("window", "pipeline", "Maintenance window", 34, 44),
  point("tag", "pipeline", "Tag pushed", 1),
  point("approved", "pipeline", "Approved", 33),
  interval("compile-1", "compile", "Attempt 1, failed", 2, 8),
  interval("compile-2", "compile", "Attempt 2", 7, 15),
  interval("bundle-1", "bundle", "Bundle", 15, 19),
  interval("unit-1", "unit", "Shard 1", 16, 24),
  interval("unit-2", "unit", "Shard 2", 16, 28),
  interval("unit-3", "unit", "Shard 3", 17, 22),
  interval("unit-4", "unit", "Shard 3, retried", 23, 30),
  interval("e2e-1", "e2e", "Chrome", 20, 32),
  interval("e2e-2", "e2e", "Firefox", 20),
  interval("deploy-1", "deploy", "Staging", 33, 39),
  interval("deploy-2", "deploy", "Production", 40),
  ...comparison,
];

/**
 * @param trackCount - How many tracks.
 * @param itemCount - How many items, over all tracks.
 * @returns Synthetic records, always the same.
 */
export const createLargeData = (
  trackCount: number,
  itemCount: number,
): { readonly tracks: readonly Track[]; readonly items: readonly Interval[] } => {
  let seed = 11;
  const random = (): number => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  return {
    tracks: Array.from({ length: trackCount }, (_, index) =>
      track(
        `t${index}`,
        index % 10 === 0 ? `Group ${index / 10 + 1}` : `Track ${index + 1}`,
        index % 10 === 0 ? undefined : `t${index - (index % 10)}`,
      ),
    ),
    items: Array.from({ length: itemCount }, (_, index) => {
      const start = random() * 600;

      return interval(
        `i${index}`,
        `t${Math.floor(random() * trackCount)}`,
        `Item ${index + 1}`,
        start,
        start + 1 + random() * 12,
      );
    }),
  };
};
