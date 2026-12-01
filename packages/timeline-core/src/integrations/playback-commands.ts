import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type PlaybackApi, playbackFeature } from "../features/playback/playback.ts";

const playbackCommands: readonly TimelineCommand<TimelineCore & PlaybackApi>[] = [
  {
    id: "playback.toggle",
    label: "Play or pause",
    category: "Play",
    keys: ["K"],
    execute: (timeline) => timeline.togglePlaying(),
  },
];

/** Adds commands that play and pause. */
export const playbackCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "playbackCommands",
  dependencies: [playbackFeature, commandsFeature],
  contributions: { commands: playbackCommands },
});
