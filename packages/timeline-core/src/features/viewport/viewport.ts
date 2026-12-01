import {
  coverExtents,
  type ContentReader,
  defineModel,
  defineTimelineFeature,
  featureOptions,
  type Model,
  type RecordSlots,
  resolveExtent,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  TimelineUsageError,
  type TimeRange,
  type TimeTick,
} from "../../core/index.ts";
import {
  clampRange,
  createTimeScale,
  describeInvalidRange,
  fitRange,
  getDuration,
  isSameRange,
  panRange,
  type RangeLimits,
  type TimeScale,
  zoomRange,
} from "../../time/index.ts";
import {
  contentFeature,
  type ContentOptions,
  getContentModel,
  getItemExtent,
} from "../content/content.ts";

/** Size of the area items are drawn in, without headers and axes, in pixels. */
export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

/** State {@link viewportFeature} keeps. */
export interface ViewportState {
  /** Times shown. */
  readonly range: TimeRange;
  /** How far rows are scrolled, in pixels. */
  readonly scrollTop: number;
  /** Size measured by the renderer; empty until it is. */
  readonly viewportSize: ViewportSize;
}

/** A change of the range shown, as {@link RangeConstraint} sees it. */
export interface RangeChange {
  /** Range it would be, as the constraints before this one leave it. */
  readonly range: TimeRange;
  /** Range it is. */
  readonly current: TimeRange;
  /** Time that stays in place, when there is one. */
  readonly anchor: number | undefined;
}

/**
 * Keeps the range shown where it may be, such as within the data loaded.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface RangeConstraint<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param change - The change.
   * @param timeline - The timeline.
   * @returns The range to show.
   */
  constrain(change: RangeChange, timeline: Timeline): TimeRange;
}

/** Options of {@link viewportFeature}. */
export interface ViewportOptions {
  /** Bounds of the range shown. It is never shorter than the time adapter allows. */
  readonly rangeLimits?: RangeLimits | undefined;
  /**
   * Constraints on the range shown, by an id of their own: the application's, then those features
   * contribute, then `rangeLimits`.
   */
  readonly rangeConstraints?: Readonly<Record<string, RangeConstraint>> | undefined;
  /** Space left on each side of what is fit, as a share of it; 0.05 by default. */
  readonly fitPadding?: number | undefined;
}

/** Members {@link viewportFeature} adds to a timeline. */
export interface ViewportApi extends RecordSlots {
  /**
   * @returns The range shown.
   */
  getRange(): TimeRange;
  /**
   * @returns The scale of the range shown; `undefined` until the viewport has a width.
   */
  getTimeScale(): TimeScale | undefined;
  /**
   * @param spacing - Least distance between major ticks, in pixels; 96 by default.
   * @returns The ticks of the range shown.
   */
  getTicks(spacing?: number): readonly TimeTick[];
  /**
   * Shows a range, as constraints let it.
   *
   * @param range - The range.
   */
  zoomTo(range: TimeRange): void;
  /**
   * @param factor - What to multiply the duration shown by: below 1 zooms in, above 1 zooms out.
   * @param anchor - Time that stays in place; the middle by default.
   */
  zoomBy(factor: number, anchor?: number): void;
  /**
   * @param delta - How far to move the range shown, in time.
   */
  panBy(delta: number): void;
  /** Shows every presented item, on tracks shown or not. Markers and overlays do not count. */
  fitToContent(): void;
  /**
   * @param itemIds - Items to show; those that do not exist are left out.
   */
  zoomToItems(itemIds: readonly string[]): void;
  /**
   * Moves the range shown as little as needed to show a range, or its start when it is too long.
   *
   * @param range - The range. It may be empty, as a point.
   */
  revealRange(range: TimeRange): void;
  /**
   * @param size - Size measured by the renderer.
   */
  setViewportSize(size: ViewportSize): void;
  /**
   * @param scrollTop - How far to scroll rows, in pixels.
   */
  setScrollTop(scrollTop: number): void;
}

/** What viewports are read from. */
export type ViewportTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  ViewportState,
  ContentOptions & ViewportOptions
>;

const DEFAULT_PADDING = 0.05;
const DEFAULT_SPACING = 96;

/**
 * @param extent - What to fit, if anything.
 * @param defaultDuration - How long a range of nothing is.
 * @param padding - Space on each side, as a share of the extent.
 * @returns The range showing it.
 */
const getFittingRange = (
  extent: TimeRange | undefined,
  defaultDuration: number,
  padding: number = DEFAULT_PADDING,
): TimeRange =>
  extent === undefined
    ? { start: 0, end: defaultDuration }
    : fitRange(extent, padding, defaultDuration);

/**
 * @param reader - The content a timeline starts with.
 * @returns The range showing it.
 */
const getInitialRange = (reader: ContentReader): TimeRange =>
  getFittingRange(
    coverExtents(reader.getItems().map((item) => resolveExtent(reader.getExtent(item), undefined))),
    reader.getTimeAdapter().defaultDuration,
  );

/**
 * Reads the scale of the range a timeline shows.
 *
 * @param timeline - A timeline with {@link viewportFeature}.
 * @returns The scale; `undefined` until the viewport has a width.
 */
export const getTimeScale: Model<ViewportTimeline, TimeScale | undefined> = defineModel(
  (timeline: ViewportTimeline) => {
    const { width } = timeline.getFeatureState("viewportSize");

    return width > 0 ? createTimeScale(timeline.getFeatureState("range"), width) : undefined;
  },
);

/** Reads the ticks of the range a timeline shows, as a function of the distance between them. */
const getTickModel = defineModel((timeline: ViewportTimeline) => {
  const scale = getTimeScale(timeline);
  const adapter = timeline.getTimeAdapter();
  const computed = new Map<number, readonly TimeTick[]>();

  return (spacing: number): readonly TimeTick[] => {
    if (scale === undefined) return [];

    const ticks =
      computed.get(spacing) ??
      adapter.getTicks(scale.range, Math.max(1, Math.floor(scale.width / spacing)));
    computed.set(spacing, ticks);

    return ticks;
  };
});

/**
 * Changes the range shown, as constraints let it.
 *
 * @param timeline - A timeline.
 * @param compute - Computes the range from the one shown.
 * @param anchor - Time that stays in place.
 * @throws TimelineUsageError when the range is empty.
 */
const changeRange = (
  timeline: ViewportTimeline,
  compute: (current: TimeRange) => TimeRange,
  anchor?: number,
): void => {
  timeline.setState("range", (current) => {
    const proposed = compute(current);
    const problem = describeInvalidRange(proposed);
    if (problem !== undefined) throw new TimelineUsageError(problem);

    const constrained = Object.values(timeline.getOption("rangeConstraints") ?? {}).reduce(
      (range, constraint) => constraint.constrain({ range, current, anchor }, timeline),
      proposed,
    );
    const { minDuration } = timeline.getTimeAdapter();

    return clampRange(constrained, { minDuration, ...timeline.getOption("rangeLimits") }, anchor);
  });
};

/**
 * Viewport: the range and the rows shown, and moving through them.
 *
 * @remarks Every change of the range goes through the constraints features contribute.
 */
export const viewportFeature: TimelineFeature<{
  readonly state: ViewportState;
  readonly options: ViewportOptions;
  readonly api: ViewportApi;
}> = defineTimelineFeature({
  name: "viewport",
  dependencies: [contentFeature],
  options: featureOptions<ViewportOptions>(),
  state: {
    range: {
      initial: getInitialRange,
      scope: "view",
      isEqual: isSameRange,
      check: describeInvalidRange,
    },
    scrollTop: {
      initial: (): number => 0,
      scope: "view",
      check: (value: number) =>
        Number.isFinite(value) && value >= 0 ? undefined : "It must be finite and not negative.",
    },
    viewportSize: {
      initial: (): ViewportSize => ({ width: 0, height: 0 }),
      scope: "session",
      isEqual: (left: ViewportSize, right: ViewportSize) =>
        left.width === right.width && left.height === right.height,
      check: ({ width, height }: ViewportSize) =>
        [width, height].every((length) => Number.isFinite(length) && length >= 0)
          ? undefined
          : "It must be finite and not negative.",
    },
  },
  createTimeline: (timeline): ViewportApi => {
    const fit = (items: readonly TimelineItem[]): void => {
      const extent = coverExtents(items.map((item) => getItemExtent(timeline, item)));
      const { defaultDuration } = timeline.getTimeAdapter();

      changeRange(timeline, () =>
        getFittingRange(extent, defaultDuration, timeline.getOption("fitPadding")),
      );
    };

    return {
      getRange: () => timeline.getFeatureState("range"),
      getTimeScale: () => getTimeScale(timeline),
      getTicks: (spacing = DEFAULT_SPACING) => getTickModel(timeline)(spacing),
      zoomTo: (range) => changeRange(timeline, () => range),
      zoomBy: (factor, anchor) =>
        changeRange(
          timeline,
          (range) => zoomRange(range, factor, anchor ?? (range.start + range.end) / 2),
          anchor,
        ),
      panBy: (delta) => changeRange(timeline, (range) => panRange(range, delta)),
      fitToContent: () => fit(getContentModel(timeline).items),
      zoomToItems: (itemIds) => {
        const { itemsById } = getContentModel(timeline);
        const items = itemIds.flatMap((id) => itemsById.get(id) ?? []);
        if (items.length > 0) fit(items);
      },
      revealRange: (target) =>
        changeRange(timeline, (range) => {
          const before = target.start - range.start;
          const after = target.end - range.end;
          if (before >= 0 && after <= 0) return range;

          const isTooLong = target.end - target.start > getDuration(range);

          return panRange(range, isTooLong || before < 0 ? before : after);
        }),
      setViewportSize: (size) => timeline.setState("viewportSize", size),
      setScrollTop: (scrollTop) => timeline.setState("scrollTop", Math.max(0, scrollTop)),
    };
  },
});
