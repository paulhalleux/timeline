import { fromWallTime, type TimelineItem, type TimelineTrack } from "@timeline/core";

import type { BookingData, RoomData } from "./bookings.ts";

export type Room = TimelineTrack<"room", RoomData>;
export type Booking = TimelineItem<"booking", BookingData>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const room = (
  id: string,
  building: string,
  timeZone: string,
  name: string,
  seats: number,
): Room => ({
  id,
  type: "room",
  data: { name, seats, building, timeZone, opens: 8, closes: 19 },
});

export const tracks: readonly Room[] = [
  room("seine", "Paris", "Europe/Paris", "Seine", 12),
  room("marne", "Paris", "Europe/Paris", "Marne", 6),
  room("loire", "Paris", "Europe/Paris", "Loire", 30),
  room("hudson", "New York", "America/New_York", "Hudson", 12),
  room("harlem", "New York", "America/New_York", "Harlem", 4),
  room("sumida", "Tokyo", "Asia/Tokyo", "Sumida", 10),
];

/**
 * Lists bookings of a week.
 *
 * @param monday - The first day of the week, at midnight, as clocks show it.
 * @returns The bookings, each at the time its room's clocks show.
 */
export const createBookings = (monday: number): readonly Booking[] => {
  const booking = (
    id: string,
    trackId: string,
    title: string,
    day: number,
    from: number,
    until: number,
    repeatsEvery?: number,
  ): Booking => {
    const timeZone = tracks.find((track) => track.id === trackId)?.data.timeZone;
    const at = (hour: number): number => fromWallTime(monday + day * DAY + hour * HOUR, timeZone);

    return {
      id,
      type: "booking",
      trackId,
      data: {
        title,
        from: at(from),
        until: at(until),
        ...(repeatsEvery === undefined
          ? {}
          : { repeats: { days: repeatsEvery, until: at(24 * 180) } }),
      },
    };
  };

  return [
    booking("standup", "seine", "Stand-up", 0, 9.5, 10, 1),
    booking("planning", "seine", "Planning", 0, 10, 12),
    // Held at once: some will have to find another room.
    booking("review", "loire", "Design review", 1, 9, 12),
    booking("interviews", "loire", "Interviews", 1, 10, 16),
    booking("workshop", "loire", "Workshop", 1, 11, 13.5),
    booking("training", "loire", "Training", 1, 14, 17.5),
    booking("town-hall", "loire", "Town hall", 3, 14, 16, 7),
    booking("budget", "marne", "Budget", 2, 13, 15),
    booking("one-to-one", "marne", "One to one", 2, 14.5, 15.5, 7),
    booking("press", "marne", "Press briefing", 4, 10, 11),
    booking("sales", "hudson", "Sales review", 0, 9, 11, 7),
    booking("onboarding", "hudson", "Onboarding", 2, 10, 17),
    booking("legal", "hudson", "Legal", 2, 13, 14),
    booking("support", "harlem", "Support rota", 0, 8, 9, 1),
    booking("demo", "harlem", "Client demo", 3, 15, 16.5),
    booking("launch", "sumida", "Launch", 1, 10, 13),
    booking("partners", "sumida", "Partners", 3, 9, 12, 14),
  ];
};
