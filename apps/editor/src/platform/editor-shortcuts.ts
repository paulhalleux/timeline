import { createAction, createShortcut } from "@ptl/platform-core";

const saveAction = createAction({
  id: "editor.save",
  title: "Save subtitle file",
  category: "File",
  handler: () => undefined,
});

const exportAction = createAction({
  id: "editor.export",
  title: "Export subtitles",
  category: "File",
  handler: () => undefined,
});

const splitCueAction = createAction({
  id: "editor.split-cue",
  title: "Split cue at playhead",
  category: "Subtitle",
  handler: () => undefined,
});

const togglePlaybackAction = createAction({
  id: "editor.toggle-playback",
  title: "Play or pause",
  category: "Playback",
  handler: () => undefined,
});

const addCueAction = createAction({
  id: "editor.add-cue",
  title: "Add subtitle cue",
  category: "Subtitle",
  handler: () => undefined,
});

/** Mock editor actions exposed through the platform action registry. */
export const editorActions = [
  saveAction,
  exportAction,
  splitCueAction,
  togglePlaybackAction,
  addCueAction,
] as const;

/** Default keyboard shortcuts editable from the settings keymap page. */
export const editorShortcuts = [
  createShortcut({
    id: "editor.save.shortcut",
    action: saveAction,
    hotkey: "Mod+S",
    preventDefault: true,
  }),
  createShortcut({
    id: "editor.export.shortcut",
    action: exportAction,
    hotkey: "Mod+Shift+E",
    preventDefault: true,
  }),
  createShortcut({
    id: "editor.split-cue.shortcut",
    action: splitCueAction,
    hotkey: "Mod+K",
    preventDefault: true,
  }),
  createShortcut({
    id: "editor.toggle-playback.shortcut",
    action: togglePlaybackAction,
    hotkey: "Space",
    preventDefault: true,
  }),
  createShortcut({
    id: "editor.add-cue.shortcut",
    action: addCueAction,
    hotkey: "Mod+Enter",
    preventDefault: true,
  }),
] as const;
