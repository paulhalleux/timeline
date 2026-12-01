/**
 * The kernel: what a timeline is made of and what a feature is written with. Built-in features
 * import nothing else of it, and everything here is public, so that a feature of another package can
 * do what they do.
 */
export { getChangedItems, type RecordChange } from "./changes.ts";
export { type Content, type ContentChange, groupByTrack } from "./content.ts";
export {
  type DeclaredItems,
  type DeclaredTracks,
  type ItemTypeDefinition,
  type ItemTypeDefinitions,
  itemType,
  type TrackTypeDefinition,
  type TrackTypeDefinitions,
  trackType,
} from "./definitions.ts";
export {
  DATA_CODES,
  type Diagnostic,
  type DiagnosticSeverity,
  MUTATION_CODES,
} from "./diagnostics.ts";
export { type ItemChanges, refuse, type TimelineDraft } from "./draft.ts";
export {
  TimelineDataError,
  TimelineDefinitionError,
  TimelineMutationError,
  TimelineUsageError,
} from "./errors.ts";
export { coverExtents, describeInvalidExtent, resolveExtent } from "./extents.ts";
export type {
  DefinitionOptions,
  FeatureApi,
  FeatureItem,
  FeatureItemDefinition,
  FeatureOptions,
  FeatureState,
  FeatureTrack,
  FeatureTrackDefinition,
  FeatureTypes,
  TimelineFeatureMap,
} from "./feature-types.ts";
export {
  type AnyTimelineFeature,
  defineTimelineFeature,
  type FeatureContext,
  featureOptions,
  type FeatureStateDefinition,
  type FeatureTimeline,
  featureType,
  type OptionContributions,
  type TimelineFeature,
  type TimelineFeatureDefinition,
  timelineFeatures,
  type TypeDeclaration,
} from "./features.ts";
export { defineModel, keepEntries, type Model, type ModelOptions, watch } from "./models.ts";
export type {
  ResolvedExtent,
  TemporalExtent,
  TimelineItem,
  TimelineTrack,
  TimeRange,
} from "./records.ts";
export type { AnyRecords, RecordSlots, Resolve } from "./slots.ts";
export type { TimeAdapter, TimeTick } from "./time-adapter.ts";
export { createTimeline } from "./timeline.ts";
export type {
  ContentReader,
  ItemOf,
  OptionsOf,
  StateOf,
  Timeline,
  TimelineCore,
  TimelineCoreOptions,
  TimelineItemOf,
  TimelineOptions,
  TimelineTrackOf,
  TrackOf,
} from "./timeline-types.ts";
export type {
  ContentUpdate,
  MutationResult,
  RecordsUpdate,
  UpdateContext,
  UpdateOptions,
  UpdateRefusal,
} from "./updates.ts";
export { functionalUpdate, isSameList, isSameShallow, isSameValue, type Updater } from "./utils.ts";
