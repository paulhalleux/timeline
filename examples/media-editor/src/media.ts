import {
  type ClipboardItemDefinition,
  clipboardFeature,
  defineTimelineFeature,
  type CopyTarget,
  type Diagnostic,
  type EditConstraint,
  editingFeature,
  type EditingItemDefinition,
  type EditingTrackDefinition,
  type ItemOperations,
  itemType,
  type LayoutItemDefinition,
  layoutFeature,
  type LayoutTrackDefinition,
  limitOverlaps,
  refuse,
  type SizingTrackDefinition,
  type TimelineDraft,
  type TimelineItem,
  trackType,
} from "@timeline/core";

/** Payload of a track of media. */
export interface MediaTrackData {
  readonly name: string;
}

/** Payload of a clip: a part of an asset, at unit speed, in frames of the timeline. */
export interface ClipData {
  readonly assetId: string;
  readonly name: string;
  /** Frame it starts at. */
  readonly position: number;
  /** Frames it lasts. */
  readonly duration: number;
  /** Frame of the asset it starts with. */
  readonly sourceOffset: number;
  /** Frames the asset has. */
  readonly sourceDuration: number;
}

/** Payload of a caption. */
export interface CaptionData {
  readonly text: string;
  readonly position: number;
  readonly duration: number;
  /** Speaker, who has a lane. */
  readonly speaker: number;
}

/** Codes of the edits of media refused. */
export const MEDIA_CODES = {
  /** A clip would show what its asset does not have. */
  OUT_OF_SOURCE: "OUT_OF_SOURCE",
  /** Something would last no frame. */
  NO_FRAME: "NO_FRAME",
  /** Something would start before the first frame. */
  BEFORE_START: "BEFORE_START",
  /** A clip would be split out of itself. */
  OUT_OF_CLIP: "OUT_OF_CLIP",
} as const;

export type Clip = TimelineItem<string, ClipData>;
export type Caption = TimelineItem<string, CaptionData>;

/** What lasts some frames. */
interface Span {
  readonly position: number;
  readonly duration: number;
}

/**
 * @param code - A code of {@link MEDIA_CODES}.
 * @param message - What is wrong.
 * @param item - The item concerned.
 * @returns The problem.
 */
const describe = (code: string, message: string, item: string): Diagnostic => ({
  code,
  message,
  severity: "error",
  item,
});

/**
 * Trims a clip, so that what it shows stays at the same frames.
 *
 * @param clip - The clip.
 * @param start - Frame it is to start at.
 * @param end - Frame it is to end at.
 * @returns Its payload, trimmed.
 * @throws TimelineMutationError when its asset does not have that, or nothing would be left.
 */
export const trimClip = ({ id, data }: Clip, start: number, end: number): ClipData => {
  const trimmed = {
    ...data,
    position: start,
    duration: end - start,
    sourceOffset: data.sourceOffset + start - data.position,
  };

  if (trimmed.duration <= 0) {
    refuse(describe(MEDIA_CODES.NO_FRAME, `“${data.name}” would have no frame left.`, id));
  }
  if (trimmed.sourceOffset < 0 || trimmed.sourceOffset + trimmed.duration > data.sourceDuration) {
    refuse(describe(MEDIA_CODES.OUT_OF_SOURCE, `“${data.name}” has no more frames.`, id));
  }

  return trimmed;
};

const clipOperations: ItemOperations<Clip> = {
  move: (draft, { id, data }, { trackId, start }) => {
    draft.updateItem(id, { trackId, data: { ...data, position: start } });
  },
  resizeStart: (draft, clip, time) => {
    const { position, duration } = clip.data;

    draft.updateItem(clip.id, { data: trimClip(clip, time, position + duration) });
  },
  resizeEnd: (draft, clip, time) => {
    draft.updateItem(clip.id, { data: trimClip(clip, clip.data.position, time) });
  },
  split: (draft, clip, time) => {
    const { name, position, duration } = clip.data;
    if (time <= position || time >= position + duration) {
      refuse(describe(MEDIA_CODES.OUT_OF_CLIP, `“${name}” is not there.`, clip.id));
    }

    const id = `${clip.id}:${time}`;
    draft.updateItem(clip.id, { data: trimClip(clip, position, time) });
    draft.addItem({ ...clip, id, data: trimClip(clip, time, position + duration) });

    return [clip.id, id];
  },
  remove: (draft, { id }) => draft.removeItem(id),
};

/**
 * Changes when a caption is.
 *
 * @param draft - The records.
 * @param caption - The caption.
 * @param start - Frame it is to start at.
 * @param end - Frame it is to end at.
 * @throws TimelineMutationError when it would last no frame.
 */
const setCaptionSpan = (
  draft: TimelineDraft,
  { id, data }: Caption,
  start: number,
  end: number,
): void => {
  if (end <= start) refuse(describe(MEDIA_CODES.NO_FRAME, "A caption lasts a frame at least.", id));

  draft.updateItem(id, { data: { ...data, position: start, duration: end - start } });
};

const captionOperations: ItemOperations<Caption> = {
  move: (draft, { id, data }, { trackId, start }) => {
    draft.updateItem(id, { trackId, data: { ...data, position: start } });
  },
  resizeStart: (draft, caption, time) =>
    setCaptionSpan(draft, caption, time, caption.data.position + caption.data.duration),
  resizeEnd: (draft, caption, time) => setCaptionSpan(draft, caption, caption.data.position, time),
  remove: (draft, { id }) => draft.removeItem(id),
};

/**
 * @param item - An item lasting some frames.
 * @returns The frames it takes.
 */
const getSpan = ({ data: { position, duration } }: TimelineItem<string, Span>) =>
  ({ kind: "interval", start: position, end: position + duration }) as const;

/**
 * Adds a copy of a clip or a caption: of a clip, the same part of the same asset.
 *
 * @param draft - The records.
 * @param item - The clip or caption.
 * @param target - Where its copy goes.
 */
const copySpan = <Data extends Span>(
  draft: TimelineDraft,
  item: TimelineItem<string, Data>,
  { id, trackId, start }: CopyTarget,
): void => draft.addItem({ ...item, id, trackId, data: { ...item.data, position: start } });

const clip = itemType<ClipData, EditingItemDefinition & ClipboardItemDefinition>({
  getExtent: getSpan,
  operations: clipOperations,
  copyItem: copySpan,
});

/** Nothing starts before the first frame. */
const afterStart: EditConstraint = {
  check: ({ items, reader }) =>
    items.flatMap((item) => {
      const extent = reader.getExtent(item);
      const start = extent.kind === "point" ? extent.time : extent.start;

      return start >= 0
        ? []
        : [describe(MEDIA_CODES.BEFORE_START, "Nothing starts before the first frame.", item.id)];
    }),
};

/** Clips of a track follow each other; captions are at the same time on their speakers' lanes. */
const oneClipAtOnce = limitOverlaps({ includes: ({ type }) => type !== "caption" });

type MediaTrackDefinition = LayoutTrackDefinition & SizingTrackDefinition & EditingTrackDefinition;

/** Tracks of media, clips and captions: what they are, and how they are edited. */
export const mediaFeature = defineTimelineFeature({
  name: "media",
  dependencies: [layoutFeature, editingFeature, clipboardFeature],
  trackTypes: {
    video: trackType<MediaTrackData, MediaTrackDefinition>({
      accepts: ["videoClip"],
      layout: { height: 72, padding: { top: 2, bottom: 2 }, overlap: { mode: "overlay" } },
      sizing: { minHeight: 32, maxHeight: 200 },
    }),
    audio: trackType<MediaTrackData, MediaTrackDefinition>({
      accepts: ["audioClip"],
      layout: { height: 56, padding: { top: 2, bottom: 2 }, overlap: { mode: "overlay" } },
      sizing: { minHeight: 28, maxHeight: 200 },
    }),
    captions: trackType<MediaTrackData, MediaTrackDefinition>({
      accepts: ["caption"],
      layout: {
        height: 48,
        padding: { top: 2, bottom: 2 },
        overlap: { mode: "fixed", laneCount: 2, laneGap: 2, collision: "diagnostic" },
      },
      sizing: { resizable: false },
    }),
  },
  itemTypes: {
    videoClip: clip,
    audioClip: clip,
    caption: itemType<
      CaptionData,
      EditingItemDefinition & LayoutItemDefinition & ClipboardItemDefinition
    >({
      getExtent: getSpan,
      getLayout: ({ data }) => ({ lane: data.speaker }),
      operations: captionOperations,
      copyItem: copySpan,
    }),
  },
  contributions: { constraints: { afterStart, oneClipAtOnce } },
});
