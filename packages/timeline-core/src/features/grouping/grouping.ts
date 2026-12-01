import {
  defineModel,
  defineTimelineFeature,
  featureOptions,
  isSameValue,
  type RecordSlots,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  trackType,
} from "../../core/index.ts";
import { contentFeature, type TrackSource } from "../content/content.ts";
import { hierarchyFeature, type TrackParentSource } from "../hierarchy/hierarchy.ts";

/** What tracks have in common. */
export interface TrackGroup {
  /** Identity, unique among groups. */
  readonly id: string;
  /** Name people read. */
  readonly label: string;
}

/** Payload of the `group` type. */
export interface GroupData extends TrackGroup {
  /** How many tracks it has. */
  readonly count: number;
}

/** Options of {@link groupingFeature}. */
export interface GroupingOptions extends RecordSlots {
  /**
   * @param track - One of the application's tracks.
   * @returns The group it is in, if any. Leave out those nested in others: they are where these are.
   */
  getTrackGroup?(track: this["~track"]): TrackGroup | undefined;
}

/** Members {@link groupingFeature} adds to a timeline. */
export interface GroupingApi {
  /**
   * @param groupId - Id of a group.
   * @returns Id of the track it is presented as.
   */
  getGroupTrackId(groupId: string): string;
}

/** What groups are read from. */
type GroupingTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  object,
  { getTrackGroup?(track: TimelineTrack): TrackGroup | undefined }
>;

/**
 * @param groupId - Id of a group.
 * @returns Id of the track it is presented as, which no other track should have.
 */
const toTrackId = (groupId: string): string => `group:${groupId}`;

/** Reads the group of each track that has one: the same list while callbacks say the same. */
const getGroups = defineModel(
  (timeline: GroupingTimeline): readonly (readonly [trackId: string, group: TrackGroup])[] => {
    const getTrackGroup = timeline.getOption("getTrackGroup");
    if (getTrackGroup === undefined) return [];

    return timeline.getTracks().flatMap((track) => {
      const group = getTrackGroup(track);

      return group === undefined ? [] : [[track.id, group] as const];
    });
  },
  { isEqual: isSameValue },
);

/** Reads the id of the group of each track that has one. */
const getGroupIds = defineModel(
  (timeline: GroupingTimeline) =>
    new Map(getGroups(timeline).map(([trackId, { id }]) => [trackId, id])),
);

/** Reads the tracks groups are presented as, in the order of their first track. */
const getGroupTracks = defineModel(
  (timeline: GroupingTimeline): readonly TimelineTrack<"group", GroupData>[] => {
    const groups = new Map<string, GroupData>();
    for (const [, { id, label }] of getGroups(timeline)) {
      groups.set(id, { id, label, count: (groups.get(id)?.count ?? 0) + 1 });
    }

    return [...groups.values()].map((data) =>
      Object.freeze({ id: toTrackId(data.id), type: "group", data }),
    );
  },
);

/** Presents each group as a track. */
const groupSource: TrackSource<GroupingTimeline> = { getTracks: getGroupTracks };

/** Nests tracks in their group. */
const groupParents: TrackParentSource<GroupingTimeline> = {
  getParent: ({ id }, timeline) => {
    const groupId = getGroupIds(timeline).get(id);

    return groupId === undefined ? undefined : toTrackId(groupId);
  },
};

/**
 * Grouping: tracks under others computed from what they have in common.
 *
 * @remarks Groups are presented, and part of no content: they are expanded, laid out and summarized as any
 * track, and come after the tracks in none.
 */
export const groupingFeature: TimelineFeature<{
  readonly options: GroupingOptions;
  readonly api: GroupingApi;
  readonly track: TimelineTrack<"group", GroupData>;
}> = defineTimelineFeature({
  name: "grouping",
  dependencies: [contentFeature, hierarchyFeature],
  options: featureOptions<GroupingOptions>(),
  trackTypes: { group: trackType<GroupData>() },
  contributions: {
    trackSources: { grouping: groupSource },
    trackParents: { grouping: groupParents },
  },
  createTimeline: (): GroupingApi => ({ getGroupTrackId: toTrackId }),
});
