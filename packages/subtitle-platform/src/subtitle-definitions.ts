import {
  createContextKey,
  createElementShortcutScope,
  createExtensionPoint,
  createMenu,
  createMenuRoot,
  createSetting,
  createSettingsGroup,
  createSettingsPage,
} from "@ptl/platform-core";
import type { AnySubtitleFormat } from "@subtitle/editor-core";

/** Dynamic subtitle formats contributed by independent format plugins. */
export const subtitleFormats = createExtensionPoint<AnySubtitleFormat>({
  id: "subtitle.formats",
  key: (format) => format.id,
  duplicates: "error",
});

/** Whether one canonical subtitle document is open. */
export const subtitleHasDocument = createContextKey({
  id: "subtitle.hasDocument",
  defaultValue: false,
});

/** Whether the current document differs from its saved revision. */
export const subtitleDirty = createContextKey({
  id: "subtitle.dirty",
  defaultValue: false,
});

/** Whether at least one cue is selected. */
export const subtitleHasSelection = createContextKey({
  id: "subtitle.hasSelection",
  defaultValue: false,
});

/** Whether editor history can move backward. */
export const subtitleCanUndo = createContextKey({
  id: "subtitle.canUndo",
  defaultValue: false,
});

/** Whether editor history can move forward. */
export const subtitleCanRedo = createContextKey({
  id: "subtitle.canRedo",
  defaultValue: false,
});

/** Identifier of the source format for the open document. */
export const subtitleActiveFormatId = createContextKey<string | undefined>({
  id: "subtitle.activeFormatId",
  defaultValue: undefined,
});

/** Element scope shared by subtitle editing surfaces. */
export const subtitleEditorScope = createElementShortcutScope("subtitle.editor");

/** Main subtitle file menu. */
export const subtitleFileMenu = createMenuRoot({
  id: "subtitle.file",
  title: "File",
  order: 10,
  groupOrder: ["open", "save", "export", "close"],
});

/** Dynamic export targets nested under the subtitle file menu. */
export const subtitleExportMenu = createMenu({
  id: "subtitle.file.export",
  title: "Export As",
});

/** Root page for subtitle settings. */
export const subtitleSettingsPage = createSettingsPage({
  id: "subtitle",
  title: "Subtitles",
  order: 30,
});

/** General subtitle editor settings group. */
export const subtitleGeneralSettings = createSettingsGroup({
  id: "subtitle.general",
  title: "General",
  page: subtitleSettingsPage,
});

/** Preferred format selected for generic save/export commands. */
export const defaultSubtitleFormat = createSetting({
  id: "subtitle.defaultFormat",
  title: "Default subtitle format",
  group: subtitleGeneralSettings,
  defaultValue: "srt",
  control: { type: "string", placeholder: "srt" },
});

/** Whether timing commands should snap to a configured frame grid. */
export const snapTimingToFrames = createSetting({
  id: "subtitle.snapTimingToFrames",
  title: "Snap timing to frames",
  group: subtitleGeneralSettings,
  defaultValue: false,
  control: { type: "boolean" },
});
