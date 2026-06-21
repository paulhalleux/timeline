import { describe, expect, test } from "bun:test";
import { createStore } from "@ptl/store";
import {
  cueContentToPlainText,
  microseconds,
  milliseconds,
  seconds,
  subtitleCueId,
} from "@subtitle/core";
import { srtFormat } from "@subtitle/format-srt";

import { createSubtitleEditor } from "./create-subtitle-editor";

const createEditor = () => {
  let id = 0;
  return createSubtitleEditor({
    formats: createStore([srtFormat]).readonly(),
    ids: { cueId: () => subtitleCueId(`generated-${++id}`) },
  });
};

describe("subtitle editor", () => {
  test("detects, opens, edits, undoes, and redoes a document", async () => {
    const editor = createEditor();
    const imported = await editor.open({
      fileName: "example.SRT",
      bytes: new TextEncoder().encode("1\n00:00:01,000 --> 00:00:03,000\nHello\n"),
    });
    const cue = imported.document.tracks[0]!.cues[0]!;
    editor.execute({
      type: "update-cue-content",
      cueId: cue.id,
      content: [{ type: "text", value: "Updated" }],
    });
    expect(editor.documentState.get().dirty).toBe(true);
    expect(
      cueContentToPlainText(
        editor.documentState.get().document!.tracks[0]!.cues[0]!.payload.content,
      ),
    ).toBe("Updated");
    editor.undo();
    expect(
      cueContentToPlainText(
        editor.documentState.get().document!.tracks[0]!.cues[0]!.payload.content,
      ),
    ).toBe("Hello");
    editor.redo();
    expect(editor.historyState.get().canUndo).toBe(true);
  });

  test("moves and resizes the last cue through immutable timing commands", async () => {
    const editor = createEditor();
    const imported = await editor.open({
      fileName: "last-cue.srt",
      bytes: new TextEncoder().encode(
        "1\n00:00:01,000 --> 00:00:02,000\nFirst\n\n2\n00:00:03,000 --> 00:00:04,000\nLast\n",
      ),
    });
    const cue = imported.document.tracks[0]!.cues[1]!;
    editor.execute({
      type: "update-cue-timing",
      cueId: cue.id,
      timing: { start: seconds(4), end: seconds(6) },
    });
    expect(editor.documentState.get().document!.tracks[0]!.cues[1]!.timing).toEqual({
      start: seconds(4),
      end: seconds(6),
    });
  });

  test("coalesces continuous timing edits into one undo entry", async () => {
    const editor = createEditor();
    const imported = await editor.open({
      fileName: "drag.srt",
      bytes: new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\nDrag\n"),
    });
    const cue = imported.document.tracks[0]!.cues[0]!;
    for (const offset of [100, 200, 300]) {
      editor.execute(
        {
          type: "update-cue-timing",
          cueId: cue.id,
          timing: {
            start: milliseconds(1_000 + offset),
            end: milliseconds(2_000 + offset),
          },
        },
        "timeline-drag",
      );
    }

    editor.undo();
    expect(editor.documentState.get().document!.tracks[0]!.cues[0]!.timing).toEqual(cue.timing);
    expect(editor.historyState.get().canUndo).toBe(false);
  });

  test("requires explicit acknowledgement for lossy exports", async () => {
    const editor = createEditor();
    await editor.open({
      fileName: "example.srt",
      bytes: new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\nHello\n"),
    });
    const cue = editor.documentState.get().document!.tracks[0]!.cues[0]!;
    editor.execute({
      type: "update-cue-content",
      cueId: cue.id,
      content: [
        {
          type: "voice",
          name: "Alice",
          children: [{ type: "text", value: "Hello" }],
        },
      ],
    });
    await expect(editor.export({ format: srtFormat })).rejects.toThrow(
      "losses must be acknowledged",
    );
    const result = await editor.export({
      format: srtFormat,
      acknowledgeLosses: true,
    });
    expect(result.bytes.length).toBeGreaterThan(0);
    editor.setPlayhead(microseconds(-1));
    expect(editor.uiState.get().playhead).toBe(microseconds(0));
  });

  test("re-runs quality diagnostics when inspection settings change", async () => {
    const editor = createEditor();
    const imported = await editor.open({
      fileName: "empty.srt",
      bytes: new TextEncoder().encode("1\n00:00:01,000 --> 00:00:03,000\nText\n"),
    });
    const cue = imported.document.tracks[0]!.cues[0]!;
    editor.execute({
      type: "update-cue-content",
      cueId: cue.id,
      content: [],
    });
    expect(editor.documentState.get().diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      "empty-cue",
    );

    editor.setInspectionOptions({
      detectOverlaps: false,
      detectEmptyCues: false,
      minimumDurationMs: 0,
      maximumCharactersPerSecond: 0,
      maximumLines: 0,
    });
    expect(editor.documentState.get().diagnostics).toEqual([]);
    editor.undo();
    expect(editor.documentState.get().diagnostics).toEqual([]);
  });
});
