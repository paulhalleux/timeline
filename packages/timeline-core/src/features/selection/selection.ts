import {
  type ContentChange,
  defineTimelineFeature,
  featureOptions,
  isSameValue,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
} from "../../core/index.ts";
import { describeInvalidRange } from "../../time/index.ts";
import { type ContentOptions, getContentModel } from "../content/content.ts";

/** A region of time selected, on some tracks or on all. */
export interface SelectedRange {
  readonly time: TimeRange;
  /** Tracks it is on; every track without it. */
  readonly tracks?: readonly string[];
}

/** What is selected, by id, in the order it was. Nothing is when it is empty. */
export interface TimelineSelection {
  readonly tracks: readonly string[];
  readonly items: readonly string[];
  readonly range?: SelectedRange;
}

/** State {@link selectionFeature} keeps. */
export interface SelectionState {
  readonly selection: TimelineSelection;
}

/**
 * Decides what can be selected.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface SelectionRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An item.
   * @param timeline - The timeline.
   * @returns Whether the rule lets the item be selected. An item can be when every rule does.
   */
  isSelectable?(item: TimelineItem, timeline: Timeline): boolean;
  /**
   * @param track - A track.
   * @param timeline - The timeline.
   * @returns Whether the rule lets the track be selected.
   */
  isTrackSelectable?(track: TimelineTrack, timeline: Timeline): boolean;
}

/** Options of {@link selectionFeature}. */
export interface SelectionOptions {
  /** Rules deciding what can be selected, by an id of their own; everything without them. */
  readonly selectionRules?: Readonly<Record<string, SelectionRule>> | undefined;
}

/** How selecting something affects what was. */
export interface SelectOptions {
  /** Whether the rest stays selected: what was selected already is then unselected. */
  readonly additive?: boolean;
}

/** Members {@link selectionFeature} adds to a timeline. */
export interface SelectionApi {
  /**
   * @returns What is selected, shown or not.
   */
  getSelection(): TimelineSelection;
  /**
   * @param selection - What to select; what does not exist, or cannot be selected, is left out.
   */
  setSelection(selection: Partial<TimelineSelection>): void;
  /**
   * @param itemId - Item id.
   * @param options - Whether the rest stays selected.
   */
  selectItem(itemId: string, options?: SelectOptions): void;
  /**
   * @param trackId - Track id.
   * @param options - Whether the rest stays selected.
   */
  selectTrack(trackId: string, options?: SelectOptions): void;
  /**
   * @param time - A region of time.
   * @param tracks - Tracks it is on; every track without them.
   */
  selectRange(time: TimeRange, tracks?: readonly string[]): void;
  /** Selects nothing. */
  clearSelection(): void;
  /**
   * @param itemId - Item id.
   * @returns Whether it is selected.
   */
  isItemSelected(itemId: string): boolean;
  /**
   * @param trackId - Track id.
   * @returns Whether it is selected.
   */
  isTrackSelected(trackId: string): boolean;
  /**
   * @param itemId - Item id.
   * @returns Whether it exists and can be selected.
   */
  isItemSelectable(itemId: string): boolean;
}

/** What selections are read from. */
type SelectionTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  SelectionState,
  ContentOptions & SelectionOptions
>;

const EMPTY_SELECTION: TimelineSelection = Object.freeze({
  tracks: Object.freeze([]),
  items: Object.freeze([]),
});

/**
 * @param ids - Ids.
 * @param id - An id.
 * @returns The ids without it, or with it at the end when it was not among them.
 */
const toggle = (ids: readonly string[], id: string): readonly string[] =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

/**
 * Keeps part of a selection.
 *
 * @param selection - The selection.
 * @param keepTrack - Tells which tracks to keep.
 * @param keepItem - Tells which items to keep.
 * @returns The part kept; the same selection when all of it is.
 */
const filterSelection = (
  selection: TimelineSelection,
  keepTrack: (id: string) => boolean,
  keepItem: (id: string) => boolean,
): TimelineSelection => {
  const { range } = selection;
  const rangeTracks = range?.tracks?.filter(keepTrack);
  // A region whose tracks are all gone selects nothing, rather than every track.
  const keptRange =
    range === undefined || rangeTracks?.length === 0
      ? undefined
      : { time: range.time, ...(rangeTracks === undefined ? {} : { tracks: rangeTracks }) };
  const kept: TimelineSelection = {
    tracks: selection.tracks.filter(keepTrack),
    items: selection.items.filter(keepItem),
    ...(keptRange === undefined ? {} : { range: keptRange }),
  };

  return isSameValue(kept, selection) ? selection : Object.freeze(kept);
};

/**
 * Forgets records that no longer exist.
 *
 * @param selection - A selection.
 * @param change - A change of content.
 * @returns The selection, without what the change removed.
 */
const forgetRemoved = (
  selection: TimelineSelection,
  { previous, current }: ContentChange,
): TimelineSelection =>
  filterSelection(
    selection,
    // Computed records, which are not among the content, are never removed from it.
    (id) => !previous.tracksById.has(id) || current.tracksById.has(id),
    (id) => !previous.itemsById.has(id) || current.itemsById.has(id),
  );

/**
 * @param timeline - A timeline.
 * @param itemId - Item id.
 * @returns Whether it exists and can be selected.
 */
const isItemSelectable = (timeline: SelectionTimeline, itemId: string): boolean => {
  const item = getContentModel(timeline).itemsById.get(itemId);
  const rules = Object.values(timeline.getOption("selectionRules") ?? {});

  return item !== undefined && rules.every((rule) => rule.isSelectable?.(item, timeline) ?? true);
};

/**
 * @param timeline - A timeline.
 * @param trackId - Track id.
 * @returns Whether it exists and can be selected.
 */
const isTrackSelectable = (timeline: SelectionTimeline, trackId: string): boolean => {
  const track = getContentModel(timeline).tracksById.get(trackId);
  const rules = Object.values(timeline.getOption("selectionRules") ?? {});

  return (
    track !== undefined && rules.every((rule) => rule.isTrackSelectable?.(track, timeline) ?? true)
  );
};

/**
 * Selection of tracks, items, and regions of time.
 *
 * @remarks What is selected stays so while it is hidden, collapsed, or out of sight, until it is
 * removed from the timeline.
 */
export const selectionFeature: TimelineFeature<{
  readonly state: SelectionState;
  readonly options: SelectionOptions;
  readonly api: SelectionApi;
}> = defineTimelineFeature({
  name: "selection",
  options: featureOptions<SelectionOptions>(),
  state: {
    selection: {
      initial: () => EMPTY_SELECTION,
      scope: "session",
      isEqual: isSameValue,
      check: ({ range }: TimelineSelection) =>
        range === undefined ? undefined : describeInvalidRange(range.time),
      reconcile: forgetRemoved,
    },
  },
  createTimeline: (timeline): SelectionApi => {
    const getSelection = (): TimelineSelection => timeline.getFeatureState("selection");

    const setSelection = (selection: Partial<TimelineSelection>): void => {
      timeline.setState(
        "selection",
        filterSelection(
          { ...EMPTY_SELECTION, ...selection },
          (id) => isTrackSelectable(timeline, id),
          (id) => isItemSelectable(timeline, id),
        ),
      );
    };

    return {
      getSelection,
      setSelection,
      selectItem: (itemId, { additive = false } = {}) => {
        // What cannot be selected, such as a summary, leaves what is selected as it is.
        if (!isItemSelectable(timeline, itemId)) return;

        const current = getSelection();

        setSelection(
          additive ? { ...current, items: toggle(current.items, itemId) } : { items: [itemId] },
        );
      },
      selectTrack: (trackId, { additive = false } = {}) => {
        if (!isTrackSelectable(timeline, trackId)) return;

        const current = getSelection();

        setSelection(
          additive
            ? { ...current, tracks: toggle(current.tracks, trackId) }
            : { tracks: [trackId] },
        );
      },
      selectRange: (time, tracks) =>
        setSelection({ range: { time, ...(tracks === undefined ? {} : { tracks }) } }),
      clearSelection: () => setSelection(EMPTY_SELECTION),
      isItemSelected: (itemId) => getSelection().items.includes(itemId),
      isTrackSelected: (trackId) => getSelection().tracks.includes(trackId),
      isItemSelectable: (itemId) => isItemSelectable(timeline, itemId),
    };
  },
});
