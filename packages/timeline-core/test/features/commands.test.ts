import { describe, expect, it, vi } from "vitest";

import {
  commandFeatures,
  createTimeline,
  defineTimelineFeature,
  commandsFeature,
  editableTimelineFeatures,
  editorFeatures,
  type EditingApi,
  genericClipboardFeature,
  genericEditingFeature,
  type HistoryApi,
  type KeyInput,
  matchesKey,
  playbackCommandsFeature,
  playbackFeature,
  standardTimelineFeatures,
  type TimelineCommand,
  type TimelineCore,
  timelineFeatures,
} from "../../src/index.ts";

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...editableTimelineFeatures(),
  ...commandFeatures(),
  ...editorFeatures(),
  genericEditing: genericEditingFeature,
  genericClipboard: genericClipboardFeature,
  playback: playbackFeature,
  playbackCommands: playbackCommandsFeature,
});

const interval = (id: string, start: number, end?: number, trackId = "t") =>
  ({ id, type: "interval", trackId, data: { start, end } }) as const;
const track = (id: string) => ({ id, type: "track", data: { label: id } }) as const;

const create = (commands?: readonly TimelineCommand[]) =>
  createTimeline({
    features,
    tracks: [track("t"), track("u")],
    items: [interval("a", 0, 10), interval("b", 20, 40)],
    contentOwner: "timeline",
    commands,
    initialState: {
      range: { start: 0, end: 100 },
      viewportSize: { width: 100, height: 400 },
      snapping: false,
    },
  });

const getIds = (timeline: ReturnType<typeof create>) => timeline.getItems().map(({ id }) => id);

const press = (binding: string): KeyInput => {
  const parts = binding.split("+");

  return {
    key: parts.at(-1) ?? "",
    metaKey: parts.includes("Cmd"),
    ctrlKey: parts.includes("Ctrl"),
    shiftKey: parts.includes("Shift"),
    altKey: parts.includes("Alt"),
  };
};

describe("matchesKey", () => {
  it.each([
    ["Mod+Z", "Ctrl+z", true],
    ["Mod+Z", "Cmd+Z", true],
    ["Mod+Z", "Ctrl+Shift+Z", false],
    ["Mod+Z", "z", false],
    ["Mod+Shift+Z", "Cmd+Shift+Z", true],
    ["S", "s", true],
    ["S", "Alt+s", false],
    ["S", "Shift+S", false],
    ["Space", " ", true],
    ["?", "Shift+?", true],
    ["Delete", "Delete", true],
    ["Delete", "Shift+Delete", false],
  ])("%s, by %s: %s", (binding, pressed, expected) => {
    expect(matchesKey(binding, press(pressed))).toBe(expected);
  });

  it("takes plus for a key", () => {
    expect(matchesKey("+", { ...press("x"), key: "+", shiftKey: true })).toBe(true);
    expect(matchesKey("Mod++", { ...press("Ctrl+x"), key: "+" })).toBe(true);
  });
});

describe("commandsFeature", () => {
  it("runs commands by id and by key, when they can run", () => {
    const timeline = create();
    expect(timeline.canExecuteCommand("edit.delete")).toBe(false);
    expect(timeline.executeCommand("edit.delete")).toBe(false);
    expect(timeline.executeCommand("nothing")).toBe(false);

    timeline.selectItem("a");
    expect(timeline.handleKey(press("Delete"))).toBe(true);
    expect(getIds(timeline)).toEqual(["b"]);
    expect(timeline.handleKey(press("Ctrl+z"))).toBe(true);
    expect(getIds(timeline)).toEqual(["a", "b"]);
    expect(timeline.handleKey(press("Ctrl+Shift+Z"))).toBe(true);
    expect(getIds(timeline)).toEqual(["b"]);
    expect(timeline.handleKey(press("q"))).toBe(false);
  });

  it("lists those of the application first, and replaces others of the same id", () => {
    const execute = vi.fn<() => void>();
    const timeline = create([
      { id: "app.save", label: "Save", keys: ["Mod+S"], execute },
      { id: "edit.delete", label: "Archive", keys: ["Delete"], execute },
    ]);
    const listed = timeline.getCommands();

    expect(listed[0]?.id).toBe("app.save");
    expect(listed.filter(({ id }) => id === "edit.delete").map(({ label }) => label)).toEqual([
      "Archive",
    ]);
    expect(timeline.handleKey(press("Delete"))).toBe(true);
    expect(timeline.handleKey(press("Cmd+s"))).toBe(true);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(getIds(timeline)).toEqual(["a", "b"]);
    expect(timeline.getCommands()).toBe(listed);
  });

  it("gives a key to the first command that can run", () => {
    const timeline = create([
      { id: "never", label: "Never", keys: ["K"], isEnabled: () => false, execute: () => {} },
    ]);

    expect(timeline.handleKey(press("k"))).toBe(true);
    expect(timeline.isPlaying()).toBe(true);
  });

  it("takes those of other features", () => {
    const tidy: TimelineCommand<TimelineCore & EditingApi & HistoryApi> = {
      id: "tidy",
      label: "Tidy",
      isEnabled: (timeline) => !timeline.canUndo(),
      execute: (timeline) => {
        timeline.removeItems(timeline.getItems().map(({ id }) => id));
      },
    };
    const timeline = createTimeline({
      features: {
        ...features,
        tidy: defineTimelineFeature({
          name: "tidy",
          dependencies: [commandsFeature],
          contributions: { commands: [tidy] },
        }),
      },
      tracks: [track("t")],
      items: [interval("a", 0, 10)],
      contentOwner: "timeline",
    });

    expect(timeline.executeCommand("tidy")).toBe(true);
    expect(timeline.getItems()).toEqual([]);
    expect(timeline.executeCommand("tidy")).toBe(false);
  });

  it("splits at the cursor what is selected, or everything there", () => {
    const timeline = create();
    expect(timeline.canExecuteCommand("edit.split")).toBe(false);
    timeline.setCursor(5);
    timeline.selectItem("b");
    expect(timeline.canExecuteCommand("edit.split")).toBe(false);
    timeline.clearSelection();
    expect(timeline.executeCommand("edit.split")).toBe(true);
    expect(getIds(timeline)).toEqual(["a", "b", "a:5"]);
  });

  it("zooms, fits, and selects nothing", () => {
    const timeline = create();
    timeline.executeCommand("view.zoomIn");
    expect(timeline.getRange()).toEqual({ start: 10, end: 90 });
    timeline.executeCommand("view.zoomOut");
    expect(timeline.getRange()).toEqual({ start: 0, end: 100 });
    expect(timeline.canExecuteCommand("selection.clear")).toBe(false);
    timeline.selectItem("a");
    expect(timeline.handleKey(press("Escape"))).toBe(true);
    expect(timeline.getSelection().items).toEqual([]);
  });
});
