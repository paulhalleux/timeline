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
  /**
   * Whether it is made longer or shorter (`"zoom"`), moved (`"pan"`), or is another one shown as a whole
   * (`"show"`), such as that of some items.
   */
  readonly kind: "zoom" | "pan" | "show";
  /** Time that stays in place, when there is one. */
  readonly anchor: number | undefined;
  /** What changes it, such as `"follow"`; nothing when the user or the application does. */
  readonly origin: string | undefined;
}

/** What says where a change of the range comes from. */
export interface RangeChangeOptions {
  /** Name of the feature changing it. Leave it out for what the user or the application does. */
  readonly origin?: string | undefined;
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

/**
 * Reacts to changes of the range shown, such as by no longer following what is live.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface RangeHandler<Timeline extends TimelineCore = TimelineCore> {
  /**
   * Called as part of the change, once the range is written, or proposed to the application owning it.
   *
   * @param change - The change: `range` is the range to show, `current` the one before.
   * @param timeline - The timeline.
   */
  onRangeChange(change: RangeChange, timeline: Timeline): void;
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
  /** What reacts to changes of the range shown, by an id of its own. */
  readonly rangeHandlers?: Readonly<Record<string, RangeHandler>> | undefined;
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
   * @param options - Where the change comes from.
   */
  zoomTo(range: TimeRange, options?: RangeChangeOptions): void;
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
 * Reads the ticks of the range a timeline shows.
 *
 * @param timeline - A timeline with {@link viewportFeature}.
 * @param spacing - Least distance between major ticks, in pixels; 96 by default.
 * @returns The ticks; the same list until they change.
 */
export const getTicks = (
  timeline: ViewportTimeline,
  spacing: number = DEFAULT_SPACING,
): readonly TimeTick[] => getTickModel(timeline)(spacing);

/**
 * Changes the range shown, as constraints let it.
 *
 * @param timeline - A timeline.
 * @param compute - Computes the range from the one shown.
 * @param options - What kind of change it is, the time that stays in place, and where it comes from.
 * @throws TimelineUsageError when the range is empty.
 */
const changeRange = (
  timeline: ViewportTimeline,
  compute: (current: TimeRange) => TimeRange,
  {
    kind = "show",
    anchor,
    origin,
  }: RangeChangeOptions & Partial<Pick<RangeChange, "kind" | "anchor">> = {},
): void => {
  const changes: RangeChange[] = [];

  const getNext = (current: TimeRange): TimeRange => {
    const proposed = compute(current);
    const problem = describeInvalidRange(proposed);
    if (problem !== undefined) throw new TimelineUsageError(problem);

    const constrained = Object.values(timeline.getOption("rangeConstraints") ?? {}).reduce(
      (range, constraint) =>
        constraint.constrain({ range, current, kind, anchor, origin }, timeline),
      proposed,
    );
    const { minDuration } = timeline.getTimeAdapter();

    const next = clampRange(
      constrained,
      { minDuration, ...timeline.getOption("rangeLimits") },
      anchor,
    );
    if (!isSameRange(next, current)) changes.push({ range: next, current, kind, anchor, origin });

    return next;
  };

  timeline.batch(() => {
    timeline.setState("range", getNext);

    for (const change of changes) {
      for (const handler of Object.values(timeline.getOption("rangeHandlers") ?? {})) {
        handler.onRangeChange(change, timeline);
      }
    }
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
      getTicks: (spacing) => getTicks(timeline, spacing),
      zoomTo: (range, options) => changeRange(timeline, () => range, options),
      zoomBy: (factor, anchor) =>
        changeRange(
          timeline,
          (range) => zoomRange(range, factor, anchor ?? (range.start + range.end) / 2),
          { kind: "zoom", anchor },
        ),
      panBy: (delta) => changeRange(timeline, (range) => panRange(range, delta), { kind: "pan" }),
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
