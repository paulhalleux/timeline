import type { TimelineItem, TimelineTrack } from "@timeline/core";

import type {
  MaintenanceData,
  RecorderData,
  RecordingData,
  ReservationData,
  SiteData,
} from "./recorders.ts";

export type Track = TimelineTrack<"site", SiteData> | TimelineTrack<"recorder", RecorderData>;
export type Item =
  | TimelineItem<"recording", RecordingData>
  | TimelineItem<"reservation", ReservationData>
  | TimelineItem<"maintenance", MaintenanceData>;

const MINUTE = 60_000;

const recorder = (id: string, siteId: string, name: string, channels: number): Track => ({
  id,
  type: "recorder",
  data: { name, siteId, channels },
});

export const tracks: readonly Track[] = [
  { id: "studio", type: "site", data: { name: "Studio" } },
  recorder("s1", "studio", "Ingest 1", 2),
  recorder("s2", "studio", "Ingest 2", 2),
  recorder("s3", "studio", "Ingest 3", 8),
  { id: "remote", type: "site", data: { name: "Remote" } },
  recorder("r1", "remote", "OB van", 4),
  recorder("r2", "remote", "Satellite", 1),
];

/**
 * What the server holds, around a time.
 *
 * @param now - The time.
 * @returns The records.
 */
export const createItems = (now: number): readonly Item[] => {
  const at = (minutes: number): number => now + minutes * MINUTE;
  const recording = (
    id: string,
    trackId: string,
    title: string,
    from: number,
    until?: number,
  ): Item => ({
    id,
    type: "recording",
    trackId,
    data: {
      title,
      startedAt: at(from),
      ...(until === undefined ? {} : { stoppedAt: at(until) }),
    },
  });
  const reservation = (
    id: string,
    trackId: string,
    title: string,
    from: number,
    until: number,
  ): Item => ({
    id,
    type: "reservation",
    trackId,
    data: { title, from: at(from), until: at(until) },
  });
  const maintenance = (id: string, trackId: string, from: number, until: number): Item => ({
    id,
    type: "maintenance",
    trackId,
    data: { from: at(from), until: at(until) },
  });

  return [
    recording("news-am", "s1", "Morning news", -95, -35),
    recording("press", "s1", "Press conference", -12),
    reservation("news-pm", "s1", "Midday news", 20, 50),
    reservation("sport", "s1", "Sport desk", 40, 75),
    recording("feed-a", "s2", "Feed A", -30),
    // The recording goes on into what was reserved after it.
    reservation("feed-b", "s2", "Feed B", 1, 35),
    reservation("feed-c", "s2", "Feed C", 60, 100),
    recording("cam-1", "s3", "Camera 1", -50),
    recording("cam-2", "s3", "Camera 2", -48, -20),
    recording("cam-3", "s3", "Camera 3", -44),
    reservation("iso", "s3", "Isolated cameras", 15, 90),
    maintenance("ob-service", "r1", -60, -10),
    reservation("match", "r1", "Match, first half", 10, 57),
    reservation("match-2", "r1", "Match, second half", 72, 120),
    recording("sat", "r2", "Satellite, uplink 4", -70, -25),
    maintenance("sat-service", "r2", 30, 80),
    // Made before the maintenance was: the server tells it conflicts, and it stays visible.
    reservation("sat-late", "r2", "Satellite, uplink 9", 65, 95),
  ];
};

/**
 * Finds reservations that cannot be held. The application's server has the last word.
 *
 * @param items - What the server holds.
 * @returns The ids of the reservations of a recorder under maintenance.
 */
export const findConflicts = (items: readonly Item[]): ReadonlySet<string> =>
  new Set(
    items.flatMap((item) => {
      if (item.type !== "reservation") return [];

      const { from, until } = item.data;
      const conflicts = items.some(
        (other) =>
          other.type === "maintenance" &&
          other.trackId === item.trackId &&
          other.data.from < until &&
          from < other.data.until,
      );

      return conflicts ? [item.id] : [];
    }),
  );
