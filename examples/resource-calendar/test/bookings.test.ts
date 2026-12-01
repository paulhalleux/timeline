import { describe, expect, it } from "vitest";

import {
  createTimeline,
  editableTimelineFeatures,
  editorFeatures,
  commandFeatures,
  epochMilliseconds,
  groupingFeature,
  timelineFeatures,
  viewerFeatures,
} from "@timeline/core";

import { BOOKING_CODES, bookingsFeature, getClosedTimes, getOccurrences } from "../src/bookings.ts";
import { type Booking, tracks } from "../src/data.ts";

const at = (text: string) => Date.parse(text);
const PARIS = "Europe/Paris";
const [seine] = tracks;
if (seine === undefined) throw new Error("There is no room.");

const booking = (id: string, from: string, until: string, days?: number): Booking => ({
  id,
  type: "booking",
  trackId: "seine",
  data: {
    title: id,
    from: at(from),
    until: at(until),
    repeats: days === undefined ? undefined : { days, until: at("2027-01-01T00:00:00Z") },
  },
});

const weekly = booking("weekly", "2026-03-23T08:00:00Z", "2026-03-23T09:00:00Z", 7);

const create = (items: readonly Booking[]) =>
  createTimeline({
    features: timelineFeatures({
      ...viewerFeatures(),
      ...editableTimelineFeatures(),
      ...commandFeatures(),
      ...editorFeatures(),
      grouping: groupingFeature,
      bookings: bookingsFeature,
    }),
    tracks,
    items,
    contentOwner: "timeline",
    timeAdapter: epochMilliseconds({ timeZone: PARIS, quantum: 900_000 }),
    getTrackGroup: (track) =>
      track.type === "room" ? { id: track.data.building, label: track.data.building } : undefined,
    initialState: {
      range: { start: at("2026-03-23T00:00:00Z"), end: at("2026-04-06T00:00:00Z") },
      viewportSize: { width: 1_000, height: 600 },
      snapping: false,
    },
  });

describe("occurrences", () => {
  it("are at the same time of the day after clocks change", () => {
    const range = { start: at("2026-03-23T00:00:00Z"), end: at("2026-04-12T00:00:00Z") };

    expect(getOccurrences(weekly, PARIS, range).map(({ data }) => data.from)).toEqual([
      at("2026-03-30T07:00:00Z"),
      at("2026-04-06T07:00:00Z"),
    ]);
  });

  it("are bounded by the range, far from the first one, and by their last", () => {
    const daily = booking("daily", "2000-01-03T08:00:00Z", "2000-01-03T09:00:00Z", 1);
    const getCount = (start: string, end: string) =>
      getOccurrences(daily, PARIS, { start: at(start), end: at(end) }).length;

    expect(getCount("2026-06-01T00:00:00Z", "2026-06-08T00:00:00Z")).toBe(7);
    expect(getCount("2030-06-01T00:00:00Z", "2030-06-08T00:00:00Z")).toBe(0);
  });

  it("are shown, and part of no content", () => {
    const timeline = create([weekly]);

    expect(timeline.getItems()).toHaveLength(1);
    expect(timeline.getContentModel().itemsById.has("weekly:1")).toBe(true);
    expect(timeline.canEditItem("weekly:1", "move")).toBe(false);
    timeline.moveItem("weekly", { start: at("2026-03-24T09:00:00Z") });
    expect(timeline.getResolvedExtent("weekly:1")?.start).toBe(at("2026-03-31T08:00:00Z"));
  });
});

describe("rooms", () => {
  it("are closed at night and on weekends, as their clocks tell", () => {
    const range = { start: at("2026-03-27T12:00:00Z"), end: at("2026-03-30T12:00:00Z") };

    expect(getClosedTimes(seine.data, range)).toEqual([
      { start: at("2026-03-26T23:00:00Z"), end: at("2026-03-27T07:00:00Z") },
      // Over the change of offset: one hour less.
      { start: at("2026-03-27T18:00:00Z"), end: at("2026-03-30T06:00:00Z") },
      { start: at("2026-03-30T17:00:00Z"), end: at("2026-03-30T22:00:00Z") },
    ]);
  });

  it("are not booked then", () => {
    const timeline = create([weekly]);
    const result = timeline.moveItem("weekly", { start: at("2026-03-28T10:00:00Z") });

    expect(result).toMatchObject({ ok: false, diagnostics: [{ code: BOOKING_CODES.CLOSED }] });
    timeline.copyItems(["weekly"]);
    expect(timeline.paste({ time: at("2026-03-28T10:00:00Z") }).ok).toBe(false);
    expect(timeline.paste({ time: at("2026-03-25T10:04:00Z") }).ok).toBe(true);
    expect(timeline.getItem("weekly~2")?.data).toEqual({
      title: "weekly",
      from: at("2026-03-25T10:00:00Z"),
      until: at("2026-03-25T11:00:00Z"),
    });
  });

  it("are grouped, and laid out again only when days come in sight", () => {
    const timeline = create([weekly]);
    expect(
      timeline
        .getVisibleTracks()
        .map(({ id }) => id)
        .slice(0, 2),
    ).toEqual(["group:Paris", "seine"]);

    const layout = timeline.getLayoutModel();
    timeline.zoomTo({ start: at("2026-03-23T05:00:00Z"), end: at("2026-04-05T05:00:00Z") });
    expect(timeline.getLayoutModel()).toBe(layout);
    timeline.zoomTo({ start: at("2026-03-23T05:00:00Z"), end: at("2026-04-07T05:00:00Z") });
    expect(timeline.getLayoutModel()).not.toBe(layout);
  });
});
