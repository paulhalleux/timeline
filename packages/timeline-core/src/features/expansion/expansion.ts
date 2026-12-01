import {
  type Content,
  defineTimelineFeature,
  featureOptions,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import {
  getAncestorIds,
  getHierarchy,
  hierarchyFeature,
  type HierarchyTimeline,
} from "../hierarchy/hierarchy.ts";
import { type TrackOutline, type TrackRule, visibilityFeature } from "../visibility/visibility.ts";

/** Options of {@link expansionFeature}. */
export interface ExpansionOptions {
  /** Whether tracks the state does not hold are expanded; `true` by default. */
  readonly defaultExpanded?: boolean | undefined;
}

/** State {@link expansionFeature} keeps. */
export interface ExpansionState {
  /** Whether tracks are expanded, by id; those left out follow `defaultExpanded`. */
  readonly expanded: Readonly<Record<string, boolean>>;
}

/** Members {@link expansionFeature} adds to a timeline. */
export interface ExpansionApi {
  /**
   * @param trackId - Track id.
   * @returns Whether it is expanded, with tracks nested in it or not.
   */
  isTrackExpanded(trackId: string): boolean;
  /**
   * @param trackId - Track id.
   */
  expandTrack(trackId: string): void;
  /**
   * @param trackId - Track id.
   */
  collapseTrack(trackId: string): void;
  /**
   * @param trackId - Track id.
   */
  toggleTrackExpanded(trackId: string): void;
  /** Expands every track. */
  expandAll(): void;
  /** Collapses every track with others nested in it. */
  collapseAll(): void;
  /**
   * Expands what hides a track.
   *
   * @param trackId - Track id.
   */
  expandTo(trackId: string): void;
}

/** What expansion is read from. */
type ExpansionTimeline = HierarchyTimeline &
  TimelineCore<TimelineTrack, TimelineItem, ExpansionState, ExpansionOptions>;

/**
 * @param timeline - A timeline.
 * @param trackId - Track id.
 * @returns Whether it is expanded.
 */
const isExpanded = (timeline: ExpansionTimeline, trackId: string): boolean =>
  timeline.getFeatureState("expanded")[trackId] ?? timeline.getOption("defaultExpanded") ?? true;

/**
 * Expands and collapses tracks, as one change.
 *
 * @param timeline - A timeline.
 * @param trackIds - The tracks.
 * @param expanded - Whether to expand them.
 */
const setExpanded = (
  timeline: ExpansionTimeline,
  trackIds: Iterable<string>,
  expanded: boolean,
): void => {
  const ids = [...trackIds];

  timeline.setState("expanded", (current) =>
    ids.every((id) => current[id] === expanded)
      ? current
      : Object.freeze({ ...current, ...Object.fromEntries(ids.map((id) => [id, expanded])) }),
  );
};

/**
 * @param timeline - A timeline.
 * @param trackId - Track id.
 * @returns The outermost collapsed track it is nested in, if any.
 */
const findCollapsed = (timeline: ExpansionTimeline, trackId: string): string | undefined =>
  getAncestorIds(getHierarchy(timeline), trackId).findLast((id) => !isExpanded(timeline, id));

/** Hides what collapsed tracks hold: each is shown by the outermost collapsed one holding it. */
const collapsedRule: TrackRule<ExpansionTimeline> = {
  isVisible: ({ id }, timeline) => findCollapsed(timeline, id) === undefined,
  getStandIn: ({ id }, timeline) => findCollapsed(timeline, id),
};

/** Outlines nested tracks, opened by expanding them. */
const hierarchyOutline: TrackOutline<ExpansionTimeline> = {
  getLevel: (trackId, timeline) => getHierarchy(timeline).depths.get(trackId),
  isOpen: (trackId, timeline) =>
    getHierarchy(timeline).children.has(trackId) ? isExpanded(timeline, trackId) : undefined,
  setOpen: (trackId, open, timeline) => {
    setExpanded(timeline, [trackId], open);
  },
};

/**
 * Forgets tracks that no longer exist.
 *
 * @param expanded - The state.
 * @param change - A change of content.
 * @returns The state, without what the change removed.
 */
const forgetRemoved = (
  expanded: ExpansionState["expanded"],
  { previous, current }: { readonly previous: Content; readonly current: Content },
): ExpansionState["expanded"] => {
  // Computed tracks, which are not among the content, are never removed from it.
  const isKept = (id: string): boolean =>
    !previous.tracksById.has(id) || current.tracksById.has(id);
  const entries = Object.entries(expanded);
  const kept = entries.filter(([id]) => isKept(id));

  return kept.length === entries.length ? expanded : Object.freeze(Object.fromEntries(kept));
};

/**
 * Expansion: collapsed tracks hide those nested in them.
 *
 * @remarks Collapsing changes neither the hierarchy nor the selection: what is hidden stays selected,
 * and is found with `getVisibleTrack`.
 */
export const expansionFeature: TimelineFeature<{
  readonly state: ExpansionState;
  readonly options: ExpansionOptions;
  readonly api: ExpansionApi;
}> = defineTimelineFeature({
  name: "expansion",
  dependencies: [visibilityFeature, hierarchyFeature],
  options: featureOptions<ExpansionOptions>(),
  state: {
    expanded: {
      initial: (): ExpansionState["expanded"] => Object.freeze({}),
      scope: "view",
      reconcile: forgetRemoved,
    },
  },
  contributions: {
    trackRules: { expansion: collapsedRule },
    trackOutlines: { expansion: hierarchyOutline },
  },
  createTimeline: (timeline): ExpansionApi => ({
    isTrackExpanded: (trackId) => isExpanded(timeline, trackId),
    expandTrack: (trackId) => setExpanded(timeline, [trackId], true),
    collapseTrack: (trackId) => setExpanded(timeline, [trackId], false),
    toggleTrackExpanded: (trackId) =>
      setExpanded(timeline, [trackId], !isExpanded(timeline, trackId)),
    expandAll: () => setExpanded(timeline, getHierarchy(timeline).children.keys(), true),
    collapseAll: () => setExpanded(timeline, getHierarchy(timeline).children.keys(), false),
    expandTo: (trackId) =>
      setExpanded(timeline, getAncestorIds(getHierarchy(timeline), trackId), true),
  }),
});
