import { describe, expect, test } from "bun:test";
import { createPlatform } from "@ptl/platform-core";

import { subtitleEditorPlugin } from "./subtitle-editor-plugin";

describe("subtitle editor plugin", () => {
  test("imports and edits subtitle documents through platform actions", async () => {
    const platform = createPlatform({ plugins: [subtitleEditorPlugin] });
    await platform.start();
    const editor = platform.plugins.get(subtitleEditorPlugin);

    await platform.actions.execute(editor.actions.importSubtitles, {
      name: "sample.srt",
      content: "1\n00:00:01,000 --> 00:00:02,000\nHello\n",
    });
    const cue = editor.state.get().document?.cues[0];
    expect(cue?.text).toBe("Hello");

    await platform.actions.execute(editor.actions.selectCue, {
      cueId: cue?.id,
    });
    await platform.actions.execute(editor.actions.updateSelectedCue, {
      text: "Updated",
    });
    expect(editor.state.get().document?.cues[0]?.text).toBe("Updated");
    await platform.dispose();
  });
});
