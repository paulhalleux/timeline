import {
  defineTimelineFeature,
  featureOptions,
  isSameValue,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
} from "../../core/index.ts";
import { editingFeature } from "../editing/editing.ts";
import type { EditTransform } from "../editing/types.ts";
import { getTimeScale, viewportFeature, type ViewportTimeline } from "../viewport/viewport.ts";

/** A time that edits snap to. */
export interface SnapCandidate {
  readonly time: number;
  /** What it is, such as `"item"`. */
  readonly source: string;
  /** Between candidates as near, the one of the highest counts; 0 by default. */
  readonly priority?: number;
}

/** What snaps. */
export interface SnapQuery {
  /** Where candidates are looked for, around one of the times edited: others are of no use. */
  readonly range: TimeRange;
  /** The items edited, whose own times are no candidates. */
  readonly items: readonly TimelineItem[];
}

/**
 * Gives times that edits snap to.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface SnapSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param query - What snaps.
   * @param timeline - The timeline.
   * @returns The times near it.
   */
  getCandidates(query: SnapQuery, timeline: Timeline): readonly SnapCandidate[];
}

/** Options of {@link snappingFeature}. */
export interface SnappingOptions {
  /** What gives times that edits snap to, by an id of its own. */
  readonly snapSources?: Readonly<Record<string, SnapSource>> | undefined;
  /** How near a time snaps, in pixels; 8 by default. */
  readonly snapThreshold?: number | undefined;
}

/** State {@link snappingFeature} keeps. */
export interface SnappingState {
  /** Whether edits snap. Gestures can do without it anyway. */
  readonly snapping: boolean;
  /** The times snapped to by the edit in progress. */
  readonly snapGuides: readonly SnapCandidate[];
}

/** Members {@link snappingFeature} adds to a timeline. */
export interface SnappingApi {
  /**
   * @returns Whether edits snap.
   */
  isSnapping(): boolean;
  /**
   * @param snapping - Whether edits snap.
   */
  setSnapping(snapping: boolean): void;
  /**
   * @returns The times snapped to by the edit in progress.
   */
  getSnapGuides(): readonly SnapCandidate[];
}

/** What snapping is read from. */
export type SnappingTimeline = ViewportTimeline &
  TimelineCore<TimelineTrack, TimelineItem, SnappingState, SnappingOptions>;

const DEFAULT_THRESHOLD = 8;
const NO_GUIDES: readonly SnapCandidate[] = Object.freeze([]);

/** A candidate, and how far times are from it. */
interface Snap {
  readonly candidate: SnapCandidate;
  readonly offset: number;
}

/**
 * Orders snaps: the nearest first, then the highest priority, then the earliest, then by source.
 *
 * @param left - A snap.
 * @param right - Another.
 * @returns Which comes first.
 */
const compareSnaps = (left: Snap, right: Snap): number => {
  const distance = Math.abs(left.offset) - Math.abs(right.offset);
  if (Math.abs(distance) > 1e-9) return distance;

  const priority = (right.candidate.priority ?? 0) - (left.candidate.priority ?? 0);
  if (priority !== 0) return priority;
  if (left.candidate.time !== right.candidate.time) {
    return left.candidate.time - right.candidate.time;
  }

  return left.candidate.source < right.candidate.source ? -1 : 1;
};

/**
 * @param timeline - A timeline.
 * @param guides - Times snapped to.
 */
const setGuides = (timeline: SnappingTimeline, guides: readonly SnapCandidate[]): void => {
  timeline.setState("snapGuides", guides);
};

/** Takes edits to the nearest candidate. */
const snapTransform: EditTransform<SnappingTimeline> = {
  transform: ({ items, times, delta }, timeline) => {
    const scale = getTimeScale(timeline);
    if (scale === undefined || !timeline.getFeatureState("snapping")) {
      setGuides(timeline, NO_GUIDES);
      return delta;
    }

    const pixels = timeline.getOption("snapThreshold") ?? DEFAULT_THRESHOLD;
    const threshold = scale.toTime(pixels) - scale.toTime(0);
    const moved = times.map((time) => time + delta);
    const sources = Object.values(timeline.getOption("snapSources") ?? {});
    // Around each time moved: items moved together may be far from each other.
    const snaps = moved.flatMap((time) => {
      const range = { start: time - threshold, end: time + threshold };

      return sources
        .flatMap((source) => source.getCandidates({ range, items }, timeline))
        .map((candidate): Snap => ({ candidate, offset: candidate.time - time }))
        .filter(({ offset }) => Math.abs(offset) <= threshold);
    });
    const [nearest] = snaps.toSorted(compareSnaps);

    if (nearest === undefined) {
      setGuides(timeline, NO_GUIDES);
      return delta;
    }

    // Every candidate that is reached is shown, whichever was nearest.
    const snapped = delta + nearest.offset;
    const reached = snaps.filter(
      ({ offset }) => Math.abs(offset - nearest.offset) < threshold * 1e-6,
    );
    // One at each time: that of the highest priority.
    const byPriority = reached
      .map(({ candidate }) => candidate)
      .toSorted((left, right) => (left.priority ?? 0) - (right.priority ?? 0));
    setGuides(timeline, [
      ...new Map(byPriority.map((candidate) => [candidate.time, candidate])).values(),
    ]);

    return snapped;
  },
  end: (timeline) => setGuides(timeline, NO_GUIDES),
};

/**
 * Snapping: edits go to the nearest of the times features contribute.
 *
 * @remarks It knows no time to snap to. Rounding to what the time unit allows, such as whole frames, is not
 * snapping: edits always do it.
 */
export const snappingFeature: TimelineFeature<{
  readonly state: SnappingState;
  readonly options: SnappingOptions;
  readonly api: SnappingApi;
}> = defineTimelineFeature({
  name: "snapping",
  dependencies: [viewportFeature, editingFeature],
  options: featureOptions<SnappingOptions>(),
  state: {
    snapping: { initial: (): SnappingState["snapping"] => true, scope: "view" },
    snapGuides: { initial: () => NO_GUIDES, scope: "session", isEqual: isSameValue },
  },
  contributions: { editTransforms: { snapping: snapTransform } },
  createTimeline: (timeline): SnappingApi => ({
    isSnapping: () => timeline.getFeatureState("snapping"),
    setSnapping: (snapping) => timeline.setState("snapping", snapping),
    getSnapGuides: () => timeline.getFeatureState("snapGuides"),
  }),
});
