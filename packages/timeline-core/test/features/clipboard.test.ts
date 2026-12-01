import { describe, expect, it } from "vitest";

import {
  CLIPBOARD_CODES,
  clipboardFeature,
  createTimeline,
  editableTimelineFeatures,
  EDITING_CODES,
  genericClipboardFeature,
  genericEditingFeature,
  historyFeature,
  itemType,
  type MutationResult,
  defineTimelineFeature,
  standardTimelineFeatures,
  timelineFeatures,
} from "../../src/index.ts";

const notes = defineTimelineFeature({
  name: "notes",
  itemTypes: {
    note: itemType<{ readonly at: number }>({
      getExtent: ({ data }) => ({ kind: "point", time: data.at }),
    }),
  },
});
const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...editableTimelineFeatures(),
  genericEditing: genericEditingFeature,
  clipboard: clipboardFeature,
  genericClipboard: genericClipboardFeature,
  history: historyFeature,
  notes,
});

const interval = (id: string, start: number, end: number | undefined, trackId = "t") =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;
const track = (id: string) => ({ id, type: "track", data: { label: id } }) as const;

const create = (readOnly = false) =>
  createTimeline({
    features,
    tracks: [track("t"), track("u")],
    items: [
      interval("a", 10, 20),
      interval("b", 30, 50, "u"),
      interval("open", 60, undefined),
      { id: "p", type: "point", trackId: "t", data: { time: 5 } },
      { id: "n", type: "note", trackId: "t", data: { at: 0 } },
    ],
    contentOwner: "timeline",
    readOnly,
    initialState: { snapping: false },
  });

const getTimes = (timeline: ReturnType<typeof create>, ids: readonly string[]) =>
  ids.map((id) => {
    const extent = timeline.getResolvedExtent(id);

    return [timeline.getItem(id)?.trackId, extent?.start, extent?.end];
  });
const getCodes = (result: MutationResult<unknown>) =>
  result.ok ? [] : result.diagnostics.map(({ code }) => code);

describe("clipboardFeature", () => {
  it("pastes copies as far from each other as they were, as one step", () => {
    const timeline = create();
    expect(timeline.copyItems(["a", "b"])).toBe(true);
    const result = timeline.paste({ time: 100 });

    expect(result).toMatchObject({ ok: true, value: ["a~2", "b~2"] });
    expect(getTimes(timeline, ["a~2", "b~2"])).toEqual([
      ["t", 100, 110],
      ["u", 120, 140],
    ]);
    expect(timeline.paste({ trackId: "u" })).toMatchObject({ value: ["a~3", "b~3"] });
    expect(getTimes(timeline, ["a~3", "b~3"])).toEqual([
      ["u", 10, 20],
      ["u", 30, 50],
    ]);
    expect(timeline.getHistory().past.map(({ label }) => label)).toEqual(["Paste", "Paste"]);
  });

  it("pastes what was cut, as it was", () => {
    const timeline = create();
    timeline.cutItems(["a"]);
    expect(timeline.getItem("a")).toBeUndefined();

    expect(timeline.paste()).toMatchObject({ ok: true, value: ["a"] });
    expect(getTimes(timeline, ["a"])).toEqual([["t", 10, 20]]);
  });

  it("keeps points points, and what is in progress in progress", () => {
    const timeline = create();
    timeline.copyItems(["open", "p"]);
    timeline.paste({ time: 105 });

    expect(timeline.getItem("p~2")).toMatchObject({ type: "point", data: { time: 105 } });
    expect(timeline.getItem("open~2")).toMatchObject({ data: { start: 160, end: undefined } });
  });

  it("duplicates items right after them", () => {
    const timeline = create();

    expect(timeline.duplicateItems(["a", "b"])).toMatchObject({ value: ["a~2", "b~2"] });
    expect(getTimes(timeline, ["a~2", "b~2"])).toEqual([
      ["t", 50, 60],
      ["u", 70, 90],
    ]);
    expect(timeline.duplicateItems([]).ok).toBe(true);
    expect(timeline.getHistory().past).toHaveLength(1);
  });

  it("refuses what types do not say how to copy, and to paste nothing", () => {
    const timeline = create();

    expect(getCodes(timeline.paste())).toEqual([CLIPBOARD_CODES.EMPTY_CLIPBOARD]);
    expect(timeline.copyItems(["n"])).toBe(false);
    expect(timeline.canPaste()).toBe(false);
    expect(getCodes(timeline.duplicateItems(["a", "n"]))).toEqual([CLIPBOARD_CODES.NOT_COPIED]);
    expect(timeline.getItems()).toHaveLength(5);

    timeline.copyItems(["a"]);
    expect(getCodes(timeline.paste({ trackId: "nowhere" }))).toEqual(["UNKNOWN_TRACK"]);
  });

  it("lets people who only read copy, and nothing else", () => {
    const timeline = create(true);

    expect(timeline.copyItems(["a"])).toBe(true);
    expect(getCodes(timeline.paste())).toEqual([EDITING_CODES.READ_ONLY]);
    expect(getCodes(timeline.cutItems(["a"]))).toEqual([EDITING_CODES.READ_ONLY]);
  });

  it("gives copies the ids the application asks, unless they are taken", () => {
    const timeline = create();
    timeline.setOptions((previous) => ({ ...previous, generateCopyId: () => "copy" }));
    timeline.copyItems(["a", "b"]);

    expect(timeline.paste()).toMatchObject({ value: ["copy", "copy~2"] });
  });
});
