import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  addWallTime,
  commandFeatures,
  editableTimelineFeatures,
  editorFeatures,
  epochMilliseconds,
  getCalendarDays,
  groupingFeature,
  type OverlapPolicy,
  sizingFeature,
  timelineFeatures,
  type TimeRange,
  toWallTime,
  type TrackGroup,
  viewerFeatures,
} from "@timeline/core";
import { useTimeline, useTimelineSelector, useTimelineShortcuts } from "@timeline/react";
import { CommandButton, TimelineView } from "@timeline/ui";

import { bookingsFeature, type RoomData } from "./bookings.ts";
import { createBookings, tracks } from "./data.ts";
import { BookingBar, ClosedBand, GroupHeader, OccurrenceBar, RoomHeader } from "./renderers.tsx";

const features = timelineFeatures({
  ...viewerFeatures(),
  ...editableTimelineFeatures(),
  ...commandFeatures(),
  ...editorFeatures(),
  grouping: groupingFeature,
  sizing: sizingFeature,
  bookings: bookingsFeature,
});

const DAY = 86_400_000;
const QUARTER = 900_000;
const ZONES = ["Europe/Paris", "America/New_York", "Asia/Tokyo", "UTC"];

/** The ways to show bookings held at once. */
const OVERLAPS: Readonly<Record<string, OverlapPolicy>> = {
  Overlay: { mode: "overlay" },
  Stack: { mode: "stack", laneHeight: 24, laneGap: 2 },
  "Share, whole room": { mode: "share", allocation: "track", laneGap: 2 },
  "Share, where they overlap": { mode: "share", allocation: "component", laneGap: 2 },
  "Share, filling free lanes": {
    mode: "share",
    allocation: "track",
    laneGap: 2,
    expandIntoFreeLanes: true,
  },
};

/** What rooms are grouped by. */
const GROUPS: Readonly<Record<string, (room: RoomData) => TrackGroup | undefined>> = {
  Building: ({ building }) => ({ id: building, label: building }),
  Size: ({ seats }) =>
    seats < 8 ? { id: "small", label: "Small rooms" } : { id: "large", label: "Large rooms" },
  Nothing: () => undefined,
};

/**
 * @param time - A time.
 * @param timeZone - A time zone.
 * @returns The day it is in.
 */
const getDay = (time: number, timeZone: string): TimeRange => {
  const [day] = getCalendarDays({ start: time, end: time + 1 }, timeZone);

  return day ?? { start: time, end: time + DAY };
};

/**
 * @param time - A time.
 * @param timeZone - A time zone.
 * @returns The week it is in, from Monday, however long its days are.
 */
const getWeek = (time: number, timeZone: string): TimeRange => {
  const [day] = getCalendarDays({ start: time, end: time + 1 }, timeZone);
  const start = addWallTime(day?.start ?? time, (1 - (day?.weekday ?? 1)) * DAY, timeZone);

  return { start, end: addWallTime(start, 7 * DAY, timeZone) };
};

const [firstZone = "UTC"] = ZONES;
const thisWeek = getWeek(Date.now(), firstZone);
const items = createBookings(toWallTime(thisWeek.start, firstZone));

/**
 * @param props - Label, value, choices, and what is told of a choice.
 * @returns The choice.
 */
const Choice = ({
  label,
  value,
  choices,
  onChoose,
}: {
  readonly label: string;
  readonly value: string;
  readonly choices: readonly string[];
  readonly onChoose: (choice: string) => void;
}): ReactNode => (
  <label>
    {label}{" "}
    <select value={value} onChange={(event) => onChoose(event.target.value)}>
      {choices.map((choice) => (
        <option key={choice}>{choice}</option>
      ))}
    </select>
  </label>
);

export const App = (): ReactNode => {
  const [timeZone, setTimeZone] = useState(firstZone);
  const [group, setGroup] = useState("Building");
  const [overlap, setOverlap] = useState("Share, where they overlap");
  const [message, setMessage] = useState("");
  const timeAdapter = useMemo(
    () => epochMilliseconds({ timeZone, quantum: QUARTER, locale: "en-GB" }),
    [timeZone],
  );

  const timeline = useTimeline({
    features,
    tracks,
    items,
    contentOwner: "timeline",
    onContentChange: () => setMessage(""),
    timeAdapter,
    getTrackGroup: (track) => (track.type === "room" ? GROUPS[group]?.(track.data) : undefined),
    getTrackLayout: (track) =>
      track.type === "group"
        ? { height: 28 }
        : {
            height: 64,
            padding: { top: 3, bottom: 3 },
            overlap: OVERLAPS[overlap] ?? { mode: "overlay" },
          },
    initialState: { range: thisWeek },
  });
  useTimelineShortcuts(timeline);
  useEffect(
    () =>
      timeline.subscribeRefusals(({ diagnostics }) => {
        setMessage(diagnostics[0]?.message ?? "");
      }),
    [timeline],
  );

  const range = useTimelineSelector(timeline, (current) => current.getRange());
  const preview = useTimelineSelector(timeline, (current) => current.getEditPreview());
  const held = useTimelineSelector(timeline, (current) => current.getItems());
  const middle = (range.start + range.end) / 2;
  const dates = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  /** Shows as many days earlier or later. */
  const page = (direction: -1 | 1): void => {
    const days = Math.max(1, Math.round((range.end - range.start) / DAY)) * direction;

    timeline.zoomTo({
      start: addWallTime(range.start, days * DAY, timeZone),
      end: addWallTime(range.end, days * DAY, timeZone),
    });
  };

  return (
    <main>
      <section>
        <header>
          <h2>Rooms</h2>
          <button type="button" aria-label="Earlier" onClick={() => page(-1)}>
            ‹
          </button>
          <button type="button" aria-label="Later" onClick={() => page(1)}>
            ›
          </button>
          <button type="button" onClick={() => timeline.zoomTo(getDay(range.start, timeZone))}>
            Day
          </button>
          <button type="button" onClick={() => timeline.zoomTo(getWeek(middle, timeZone))}>
            Week
          </button>
          <button type="button" onClick={() => timeline.zoomTo(getWeek(Date.now(), timeZone))}>
            This week
          </button>
          <Choice label="Clocks of" value={timeZone} choices={ZONES} onChoose={setTimeZone} />
          <Choice
            label="Group by"
            value={group}
            choices={Object.keys(GROUPS)}
            onChoose={setGroup}
          />
          <Choice
            label="Held at once"
            value={overlap}
            choices={Object.keys(OVERLAPS)}
            onChoose={setOverlap}
          />
          <CommandButton timeline={timeline} id="history.undo" />
          <CommandButton timeline={timeline} id="history.redo" />
          <CommandButton timeline={timeline} id="clipboard.duplicate" />
          <CommandButton timeline={timeline} id="edit.delete" />
          <CommandButton timeline={timeline} id="tracks.collapseAll" />
          <CommandButton timeline={timeline} id="tracks.expandAll" />
          <output>
            {dates.format(range.start)} – {dates.format(range.end - 1)} · {held.length} bookings ·{" "}
            <span role="status">{preview?.diagnostics[0]?.message ?? message}</span>
          </output>
        </header>
        <TimelineView
          timeline={timeline}
          label="Rooms"
          headerWidth={180}
          getTrackLabel={({ data }) => ("label" in data ? data.label : data.name)}
          getItemLabel={(item) => (item.type === "closed" ? "Closed" : item.data.title)}
          itemRenderers={{ booking: BookingBar, occurrence: OccurrenceBar, closed: ClosedBand }}
          trackRenderers={{ room: RoomHeader, group: GroupHeader }}
          onAxisPress={(time) => timeline.setCursor(time)}
        />
      </section>
      <footer>
        <p>
          Drag bookings to move them, their ends to resize them, by quarters of an hour. Rooms open
          from 8 to 19 on weekdays, where they are. Press the axis to place the cursor: Cmd/Ctrl + C
          and V copy and paste there, Cmd/Ctrl + D duplicates, Cmd/Ctrl + Z undoes.
        </p>
      </footer>
    </main>
  );
};
