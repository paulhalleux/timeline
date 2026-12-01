import { describe, expect, it } from "vitest";

import {
  commandFeatures,
  createFrameAdapter,
  createTimeline,
  editableTimelineFeatures,
  EDITING_CODES,
  editorFeatures,
  timelineFeatures,
  viewerFeatures,
} from "@timeline/core";

import { MEDIA_CODES, mediaFeature } from "../src/media.ts";
import { FORMAT, items, tracks } from "../src/project.ts";

const create = () =>
  createTimeline({
    features: timelineFeatures({
      ...viewerFeatures(),
      ...editableTimelineFeatures(),
      ...commandFeatures(),
      ...editorFeatures(),
      media: mediaFeature,
    }),
    tracks,
    items,
    contentOwner: "timeline",
    timeAdapter: createFrameAdapter(FORMAT),
    initialState: {
      range: { start: 0, end: 1_000 },
      viewportSize: { width: 1_000, height: 400 },
    },
  });

const getClip = (timeline: ReturnType<typeof create>, id: string) => {
  const item = timeline.getItem(id);
  if (item === undefined || item.type === "caption") throw new Error(`There is no clip "${id}".`);

  const { position, duration, sourceOffset } = item.data;

  return [position, duration, sourceOffset];
};
const getCode = (result: ReturnType<ReturnType<typeof create>["moveItem"]>) =>
  result.ok ? undefined : result.diagnostics[0]?.code;

describe("clips", () => {
  it("show the same frames at the same place when trimmed", () => {
    const timeline = create();
    expect(getClip(timeline, "drone")).toEqual([480, 240, 60]);

    timeline.resizeItem("drone", { edge: "start", time: 500 });
    expect(getClip(timeline, "drone")).toEqual([500, 220, 80]);
    timeline.resizeItem("drone", { edge: "end", time: 600 });
    expect(getClip(timeline, "drone")).toEqual([500, 100, 80]);
    timeline.resizeItem("drone", { edge: "start", time: 420 });
    expect(getClip(timeline, "drone")).toEqual([420, 180, 0]);
  });

  it("are not trimmed past their source, nor to nothing", () => {
    const timeline = create();
    const trims = [
      { edge: "start", time: 419 },
      { edge: "end", time: 480 + 541 - 60 },
    ] as const;

    expect(trims.map((trim) => getCode(timeline.resizeItem("drone", trim)))).toEqual([
      MEDIA_CODES.OUT_OF_SOURCE,
      MEDIA_CODES.OUT_OF_SOURCE,
    ]);
    expect(getCode(timeline.resizeItem("drone", { edge: "end", time: 480 }))).toBe(
      MEDIA_CODES.NO_FRAME,
    );
    expect(getClip(timeline, "drone")).toEqual([480, 240, 60]);
  });

  it("are split into two that show what one did, and put back together by an undo", () => {
    const timeline = create();
    const result = timeline.splitItem("drone", 555);
    expect(result).toMatchObject({ ok: true, value: ["drone", "drone:555"] });
    expect([getClip(timeline, "drone"), getClip(timeline, "drone:555")]).toEqual([
      [480, 75, 60],
      [555, 165, 135],
    ]);
    expect(timeline.splitItem("drone", 480)).toMatchObject({
      diagnostics: [{ code: MEDIA_CODES.OUT_OF_CLIP }],
    });

    timeline.undo();
    expect(getClip(timeline, "drone")).toEqual([480, 240, 60]);
    expect(timeline.getItem("drone:555")).toBeUndefined();
  });

  it("keep whole frames, whatever pointers ask, snapping or not", () => {
    const timeline = create();
    for (const free of [true, false]) {
      const gesture = timeline.beginMove(["drone"]);
      gesture.update({ delta: 33.37, free });
      gesture.end();
      expect(getClip(timeline, "drone").every(Number.isSafeInteger)).toBe(true);
    }
  });

  it("stay on tracks of their kind, one at once, from the first frame on", () => {
    const timeline = create();

    expect(getCode(timeline.moveItem("drone", { trackId: "a1" }))).toBe(
      EDITING_CODES.TYPE_NOT_ACCEPTED,
    );
    expect(getCode(timeline.moveItem("drone", { trackId: "v1" }))).toBe(
      EDITING_CODES.TOO_MANY_OVERLAPS,
    );
    expect(getCode(timeline.moveItem("drone", { start: -1 }))).toBe(MEDIA_CODES.BEFORE_START);
    expect(timeline.moveItem("drone", { trackId: "v1", start: 43 * 30 }).ok).toBe(true);
  });

  it("snap end to end, to the frame", () => {
    const timeline = create();
    // The end of the interview is at frame 1290.
    timeline.zoomTo({ start: 1_000, end: 2_000 });
    const gesture = timeline.beginMove(["drone"]);
    gesture.update({ delta: 1_290 - 480 + 5, trackId: "v1" });
    expect(timeline.getEditPreview()?.diagnostics).toEqual([]);
    gesture.end();

    expect(getClip(timeline, "drone")).toEqual([1_290, 240, 60]);
  });
});

describe("captions", () => {
  it("are on the lanes of their speakers, at once or not", () => {
    const timeline = create();
    const lanes = timeline.getTrackRow("c1")?.items.map(({ id, lane }) => [id, lane]);

    expect(lanes).toEqual([
      ["cap-1", 0],
      ["cap-2", 1],
      ["cap-3", 0],
      ["cap-4", 1],
    ]);
    expect(timeline.moveItem("cap-3", { start: 23 * 30 }).ok).toBe(true);
  });

  it("do not support being split", () => {
    expect(create().canEditItem("cap-1", "split")).toBe(false);
  });
});

describe("tracks", () => {
  it("overlay clips on the whole of their height, whatever is edited", () => {
    const timeline = create();
    const gesture = timeline.beginMove(["drone"]);
    gesture.update({ delta: 0, trackId: "v1", free: true });

    expect(timeline.getTrackRow("v1")).toMatchObject({ height: 72 });
    expect(timeline.getItemFlags("drone")).toContain("refused");
    expect(new Set(timeline.getTrackRow("v1")?.items.map(({ height }) => height))).toEqual(
      new Set([68]),
    );
  });

  it("copies clips with what they show of their asset", () => {
    const timeline = create();
    timeline.copyItems(["drone"]);

    expect(timeline.paste({ time: 900 })).toMatchObject({ ok: true, value: ["drone~2"] });
    expect(getClip(timeline, "drone~2")).toEqual([900, ...getClip(timeline, "drone").slice(1)]);
    // Clips of a track follow each other.
    expect(timeline.paste({ time: 910 }).ok).toBe(false);
    expect(timeline.paste({ time: 1500, trackId: "a2" }).ok).toBe(false);
    timeline.undo();
    expect(timeline.getItem("drone~2")).toBeUndefined();
  });
});
