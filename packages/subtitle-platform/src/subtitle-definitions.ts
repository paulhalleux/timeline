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
  groupOrder: ["document"],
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

/** Quality inspection settings shown by subtitle editor hosts. */
export const subtitleInspectionSettings = createSettingsGroup({
  id: "subtitle.inspection",
  title: "Inspection",
  page: subtitleSettingsPage,
  order: 20,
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

/** Whether overlapping cues should be reported. */
export const inspectOverlappingCues = createSetting({
  id: "subtitle.inspection.overlaps",
  title: "Detect overlapping cues",
  group: subtitleInspectionSettings,
  defaultValue: true,
  control: { type: "boolean" },
});

/** Whether cues without visible text should be reported. */
export const inspectEmptyCues = createSetting({
  id: "subtitle.inspection.emptyCues",
  title: "Detect empty cues",
  group: subtitleInspectionSettings,
  defaultValue: true,
  control: { type: "boolean" },
});

/** Minimum acceptable cue duration in milliseconds; zero disables the rule. */
export const inspectionMinimumDuration = createSetting<number>({
  id: "subtitle.inspection.minimumDuration",
  title: "Minimum cue duration",
  group: subtitleInspectionSettings,
  defaultValue: 500,
  control: { type: "number", min: 0, max: 10_000, step: 50 },
  validate(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10_000) {
      throw new TypeError("Minimum cue duration must be between 0 and 10000 milliseconds");
    }
    return value;
  },
});

/** Maximum recommended reading speed; zero disables the rule. */
export const inspectionMaximumReadingSpeed = createSetting<number>({
  id: "subtitle.inspection.maximumReadingSpeed",
  title: "Maximum reading speed",
  group: subtitleInspectionSettings,
  defaultValue: 25,
  control: { type: "number", min: 0, max: 100, step: 1 },
  validate(value) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
      throw new TypeError("Maximum reading speed must be between 0 and 100");
    }
    return value;
  },
});

/** Maximum recommended visible lines per cue; zero disables the rule. */
export const inspectionMaximumLines = createSetting<number>({
  id: "subtitle.inspection.maximumLines",
  title: "Maximum lines per cue",
  group: subtitleInspectionSettings,
  defaultValue: 2,
  control: { type: "number", min: 0, max: 20, step: 1 },
  validate(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 20) {
      throw new TypeError("Maximum lines must be an integer between 0 and 20");
    }
    return value;
  },
});
