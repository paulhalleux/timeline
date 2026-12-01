import {
  type CommandsApi,
  commandsFeature,
  type CursorApi,
  cursorFeature,
  defineTimelineFeature,
  featureOptions,
  type SnapSource,
  snappingFeature,
  type TimelineCommand,
  type TimelineCore,
  type TimelineItem,
  type TimelineTrack,
} from "@timeline/core";

/** Options of {@link beatsFeature}. */
export interface BeatsOptions {
  /** How long a beat lasts, from 0; there are none without it. */
  readonly beat?: number;
}

/** What beats are read from. */
type BeatsTimeline = TimelineCore<TimelineTrack, TimelineItem, object, BeatsOptions>;

/** Edits snap to beats, over anything else. */
const beatSource: SnapSource<BeatsTimeline> = {
  getCandidates: ({ range }, timeline) => {
    const beat = timeline.getOption("beat");
    if (beat === undefined) return [];

    const first = Math.ceil(range.start / beat);
    const count = Math.max(0, Math.floor(range.end / beat) - first + 1);

    return Array.from({ length: count }, (_, index) => ({
      time: (first + index) * beat,
      source: "beat",
      priority: 2,
    }));
  },
};

/** Moves the cursor to the next beat. */
const nextBeat: TimelineCommand<BeatsTimeline & CursorApi & CommandsApi> = {
  id: "beats.next",
  label: "Next beat",
  keys: ["B"],
  isEnabled: (timeline) => timeline.getOption("beat") !== undefined,
  execute: (timeline) => {
    const beat = timeline.getOption("beat") ?? 1;

    timeline.setCursor((Math.floor((timeline.getCursor() ?? 0) / beat) + 1) * beat);
  },
};

/** Beats, which edits snap to, and a command moving to the next. */
export const beatsFeature = defineTimelineFeature({
  name: "beats",
  dependencies: [snappingFeature, cursorFeature, commandsFeature],
  options: featureOptions<BeatsOptions>(),
  contributions: { snapSources: { beats: beatSource }, commands: [nextBeat] },
});
