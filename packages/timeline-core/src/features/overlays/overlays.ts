import {
  defineModel,
  defineTimelineFeature,
  featureOptions,
  isSameList,
  type Model,
  type TimelineCore,
  type TimelineFeature,
  type TimeRange,
} from "../../core/index.ts";
import { intersectRanges, type TimeScale } from "../../time/index.ts";
import { getTimeScale, viewportFeature, type ViewportTimeline } from "../viewport/viewport.ts";

/** What every overlay has. */
interface OverlayBase {
  /** Identity, unique among the overlays of its source. */
  readonly id: string;
  /** Track it is limited to; it is over every track without one. */
  readonly trackId?: string | undefined;
  /** Whether it is drawn below items or above them. */
  readonly layer: "background" | "foreground";
  /** What it is, for renderers to draw it differently, such as `"cursor"`. */
  readonly role?: string | undefined;
  /** Name people read. */
  readonly label?: string | undefined;
}

/** A time, or a region of time, drawn over tracks without being an item of one. */
export type TimelineOverlay =
  | (OverlayBase & { readonly kind: "line"; readonly time: number })
  | (OverlayBase & { readonly kind: "range"; readonly range: TimeRange });

/**
 * Gives overlays, such as a cursor, markers, or the weekends.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface OverlaySource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns Its overlays.
   * @remarks It must be pure: it is asked again when something it read changes, and each source apart
   * from the others.
   */
  getOverlays(timeline: Timeline): readonly TimelineOverlay[];
}

/** Options of {@link overlaysFeature}. */
export interface OverlaysOptions {
  /** The application's overlays. */
  readonly overlays?: readonly TimelineOverlay[] | undefined;
  /** Sources of overlays, by an id of their own: drawn in order, after the application's. */
  readonly overlaySources?: Readonly<Record<string, OverlaySource>> | undefined;
}

/** An overlay as drawn. */
export interface ViewOverlay {
  /** Identity, unique among the overlays drawn. */
  readonly key: string;
  readonly overlay: TimelineOverlay;
  /** Where what is drawn of it starts, in pixels from the start of the range shown. */
  readonly x: number;
  /** Width of what is drawn of it; 0 for a line. */
  readonly width: number;
}

/** Members {@link overlaysFeature} adds to a timeline. */
export interface OverlaysApi {
  /**
   * @returns The overlays in the range shown, in the order to draw them.
   */
  getViewOverlays(): readonly ViewOverlay[];
}

/** What overlays are read from. */
export type OverlaysTimeline = ViewportTimeline &
  TimelineCore<
    ReturnType<ViewportTimeline["getTracks"]>[number],
    ReturnType<ViewportTimeline["getItems"]>[number],
    object,
    OverlaysOptions
  >;

/** Reads a model of each source, so that one changing does not ask the others again. */
const getSourceModels = defineModel((timeline: OverlaysTimeline) =>
  Object.entries(timeline.getOption("overlaySources") ?? {}).map(
    ([id, source]): readonly [
      id: string,
      read: Model<OverlaysTimeline, readonly TimelineOverlay[]>,
    ] => [id, defineModel((reader: OverlaysTimeline) => source.getOverlays(reader))],
  ),
);

/**
 * @param overlay - An overlay.
 * @param key - Its identity.
 * @param scale - The scale of the range shown.
 * @returns The overlay as drawn; nothing when it is out of the range.
 */
const drawOverlay = (
  overlay: TimelineOverlay,
  key: string,
  scale: TimeScale,
): readonly ViewOverlay[] => {
  if (overlay.kind === "line") {
    const { time } = overlay;
    const isShown = time >= scale.range.start && time <= scale.range.end;

    return isShown ? [{ key, overlay, x: scale.toX(time), width: 0 }] : [];
  }

  const shown = intersectRanges(overlay.range, scale.range);
  if (shown === undefined) return [];

  const x = scale.toX(shown.start);

  return [{ key, overlay, x, width: scale.toX(shown.end) - x }];
};

/** Reads the overlays to draw. */
const getViewOverlays = defineModel(
  (timeline: OverlaysTimeline): readonly ViewOverlay[] => {
    const scale = getTimeScale(timeline);
    if (scale === undefined) return [];

    const given = timeline.getOption("overlays") ?? [];
    const contributed = getSourceModels(timeline).flatMap(([source, read]) =>
      read(timeline).map((overlay) => ({ overlay, key: `${source}:${overlay.id}` })),
    );

    return [
      ...given.map((overlay) => ({ overlay, key: `:${overlay.id}` })),
      ...contributed,
    ].flatMap(({ overlay, key }) => drawOverlay(overlay, key, scale));
  },
  { isEqual: isSameList },
);

/**
 * Overlays: lines and regions of time drawn with the items, below or above them.
 *
 * @remarks They take no part in layout. Cursors, markers and selected regions are contributed as any
 * feature contributes its own.
 */
export const overlaysFeature: TimelineFeature<{
  readonly options: OverlaysOptions;
  readonly api: OverlaysApi;
}> = defineTimelineFeature({
  name: "overlays",
  dependencies: [viewportFeature],
  options: featureOptions<OverlaysOptions>(),
  createTimeline: (timeline): OverlaysApi => ({
    getViewOverlays: () => getViewOverlays(timeline),
  }),
});
