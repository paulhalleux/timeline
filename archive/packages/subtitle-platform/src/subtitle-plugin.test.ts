import { describe, expect, test } from "bun:test";
import { dockPlugin } from "@ptl/dock-core";
import { createPlatform } from "@ptl/platform-core";

import { srtPlugin } from "./srt-plugin";
import { subtitleCanUndo, subtitleDirty, subtitleHasDocument } from "./subtitle-definitions";
import { subtitlePlugin } from "./subtitle-plugin";

describe("subtitle platform bridge", () => {
  test("projects editor state and routes actions through editor-core", async () => {
    const platform = createPlatform({
      plugins: [srtPlugin, subtitlePlugin, dockPlugin],
    });
    await platform.start();
    const subtitle = platform.plugins.get(subtitlePlugin);
    await platform.actions.execute(subtitle.actions.openSubtitle, {
      fileName: "example.SRT",
      bytes: new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\nHello\n"),
    });
    expect(platform.context.get(subtitleHasDocument)).toBe(true);
    const cue = subtitle.editor.documentState.get().document!.tracks[0]!.cues[0]!;
    await platform.actions.execute(subtitle.actions.updateCueContent, {
      cueId: cue.id,
      content: [{ type: "text", value: "Updated" }],
    });
    expect(platform.context.get(subtitleDirty)).toBe(true);
    expect(platform.context.get(subtitleCanUndo)).toBe(true);
    await platform.actions.execute(subtitle.actions.undo);
    expect(subtitle.editor.documentState.get().dirty).toBe(false);
    subtitle.editor.setSelection([cue.id], cue.id);
    subtitle.editor.setPlayhead(cue.timing.start);
    await platform.actions.execute(subtitle.actions.splitCue);
    expect(subtitle.editor.documentState.get().document!.tracks[0]!.cues).toHaveLength(2);
    subtitle.editor.setSelection(
      subtitle.editor.documentState
        .get()
        .document!.tracks[0]!.cues.map((candidate) => candidate.id),
    );
    await platform.actions.execute(subtitle.actions.mergeCues);
    expect(subtitle.editor.documentState.get().document!.tracks[0]!.cues).toHaveLength(1);
    await platform.dispose();
  });

  test("creates empty documents and exports real bytes", async () => {
    const platform = createPlatform({
      plugins: [srtPlugin, subtitlePlugin, dockPlugin],
    });
    await platform.start();
    const subtitle = platform.plugins.get(subtitlePlugin);
    await platform.actions.execute(subtitle.actions.newSubtitle);
    expect(subtitle.editor.documentState.get().document).toBeDefined();
    const result = await platform.actions.execute(subtitle.actions.exportSubtitle, {
      format: platform.plugins.get(srtPlugin).format,
    });
    expect(result.fileExtension).toBe("srt");
    expect(result.bytes.length).toBeGreaterThan(0);
    await platform.dispose();
  });
});
