import type { TimecodeFormat, TimelineItem, TimelineTrack } from "@timeline/core";

import type { CaptionData, ClipData, MediaTrackData } from "./media.ts";

/** How frames of the project are numbered. */
export const FORMAT: TimecodeFormat = {
  frameRate: { numerator: 30_000, denominator: 1_001 },
  dropFrame: true,
};

export type MediaTrack =
  | TimelineTrack<"video", MediaTrackData>
  | TimelineTrack<"audio", MediaTrackData>
  | TimelineTrack<"captions", MediaTrackData>;
export type MediaItem =
  | TimelineItem<"videoClip", ClipData>
  | TimelineItem<"audioClip", ClipData>
  | TimelineItem<"caption", CaptionData>;

/** Frames of a second, as timecodes count them. */
const SECOND = 30;

/** Synthetic media: frames and samples are computed, not decoded. */
export const ASSETS: Readonly<
  Record<string, { readonly name: string; readonly hue: number; readonly frames: number }>
> = {
  harbour: { name: "Harbour", hue: 205, frames: 40 * SECOND },
  market: { name: "Market", hue: 28, frames: 25 * SECOND },
  interview: { name: "Interview", hue: 265, frames: 60 * SECOND },
  drone: { name: "Drone", hue: 145, frames: 18 * SECOND },
  voice: { name: "Voice over", hue: 320, frames: 70 * SECOND },
  music: { name: "Music", hue: 50, frames: 120 * SECOND },
};

export const tracks: readonly MediaTrack[] = [
  { id: "c1", type: "captions", data: { name: "Captions" } },
  { id: "v2", type: "video", data: { name: "V2" } },
  { id: "v1", type: "video", data: { name: "V1" } },
  { id: "a1", type: "audio", data: { name: "A1" } },
  { id: "a2", type: "audio", data: { name: "A2" } },
];

const clip = (
  type: "videoClip" | "audioClip",
  id: string,
  trackId: string,
  assetId: string,
  position: number,
  duration: number,
  sourceOffset: number,
): MediaItem => {
  const { name = assetId, frames = duration } = ASSETS[assetId] ?? {};

  return {
    id,
    type,
    trackId,
    data: { assetId, name, position, duration, sourceOffset, sourceDuration: frames },
  };
};

const caption = (
  id: string,
  text: string,
  position: number,
  duration: number,
  speaker: number,
): MediaItem => ({
  id,
  type: "caption",
  trackId: "c1",
  data: { text, position, duration, speaker },
});

export const items: readonly MediaItem[] = [
  clip("videoClip", "harbour", "v1", "harbour", 0, 12 * SECOND, 5 * SECOND),
  clip("videoClip", "market", "v1", "market", 12 * SECOND, 9 * SECOND, 3 * SECOND),
  clip("videoClip", "interview", "v1", "interview", 21 * SECOND, 22 * SECOND, 8 * SECOND),
  clip("videoClip", "drone", "v2", "drone", 16 * SECOND, 8 * SECOND, 2 * SECOND),
  clip("audioClip", "voice", "a1", "voice", 2 * SECOND, 18 * SECOND, 0),
  clip("audioClip", "interview-sound", "a1", "interview", 21 * SECOND, 22 * SECOND, 8 * SECOND),
  clip("audioClip", "music", "a2", "music", 0, 43 * SECOND, 10 * SECOND),
  caption("cap-1", "Every morning, the boats come in.", 2 * SECOND, 5 * SECOND, 0),
  caption("cap-2", "We have been here for forty years.", 22 * SECOND, 6 * SECOND, 1),
  caption("cap-3", "And before that?", 27 * SECOND, 3 * SECOND, 0),
  caption("cap-4", "My father was.", 31 * SECOND, 4 * SECOND, 1),
];
