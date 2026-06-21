import {
  createMenuRoot,
  createSetting,
  createSettingsGroup,
  createSettingsPage,
} from "@ptl/platform-core";

/** Main timeline menu contributed by the timeline feature. */
export const timelineMenu = createMenuRoot({
  id: "timeline.menu",
  title: "Timeline",
  order: 20,
  groupOrder: ["view", "playback", "markers", "snapping"],
});

/** Timeline configuration page. */
export const timelineSettingsPage = createSettingsPage({
  id: "timeline",
  title: "Timeline",
  description: "Configure timeline navigation and edit snapping.",
  order: 40,
});

/** Timeline snapping settings group. */
export const timelineSnappingGroup = createSettingsGroup({
  id: "timeline.snapping",
  title: "Snapping",
  page: timelineSettingsPage,
});

/** Timeline playback and viewport behavior settings group. */
export const timelinePlaybackGroup = createSettingsGroup({
  id: "timeline.playback",
  title: "Playback",
  page: timelineSettingsPage,
  order: 10,
});

/** Whether playback should keep the playhead near the viewport center. */
export const timelineFollowPlayhead = createSetting({
  id: "timeline.playback.followPlayhead",
  title: "Keep playhead centered",
  description: "Best-effort viewport following while the timeline is playing.",
  group: timelinePlaybackGroup,
  defaultValue: false,
  control: { type: "boolean" },
});

/** Frame rate used by frame-step transport actions. */
export const timelineFrameRate = createSetting({
  id: "timeline.playback.frameRate",
  title: "Frame rate",
  description: "Frames per second used when stepping the playhead.",
  group: timelinePlaybackGroup,
  defaultValue: 25,
  control: { type: "number", min: 1, max: 120, step: 1 },
  validate(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 1 || number > 120) {
      throw new TypeError("Frame rate must be between 1 and 120");
    }
    return number;
  },
});

/** Whether cue edits snap to timeline targets. */
export const timelineSnapping = createSetting({
  id: "timeline.snapping.enabled",
  title: "Snap to edit points",
  description: "Snap cue edges to other cues and the timeline boundary.",
  group: timelineSnappingGroup,
  defaultValue: true,
  control: { type: "boolean" },
});

/** Whether cue edits also snap to a regular time grid. */
export const timelineGridSnapping = createSetting({
  id: "timeline.snapping.grid",
  title: "Snap to grid",
  description: "Snap cue edits to fixed time intervals.",
  group: timelineSnappingGroup,
  defaultValue: true,
  control: { type: "boolean" },
});

/** Pixel distance within which a snap target is accepted. */
export const timelineSnapThreshold = createSetting({
  id: "timeline.snapping.threshold",
  title: "Snap threshold",
  description: "Maximum pointer distance from a snap target.",
  group: timelineSnappingGroup,
  defaultValue: 8,
  control: { type: "number", min: 1, max: 32, step: 1 },
  validate(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 1 || number > 32) {
      throw new TypeError("Snap threshold must be between 1 and 32 pixels");
    }
    return number;
  },
});

/** Time interval used by grid snapping. */
export const timelineGridSize = createSetting({
  id: "timeline.snapping.gridSize",
  title: "Grid interval",
  description: "Timeline grid spacing in milliseconds.",
  group: timelineSnappingGroup,
  defaultValue: 100,
  control: { type: "number", min: 10, max: 10_000, step: 10 },
  validate(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 10 || number > 10_000) {
      throw new TypeError("Grid interval must be between 10 and 10000 milliseconds");
    }
    return number;
  },
});
