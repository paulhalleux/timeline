import {
  aggregationFeature,
  standardAggregationsFeature,
} from "./features/aggregation/aggregation.ts";
import { clipboardFeature } from "./features/clipboard/clipboard.ts";
import { clockFeature } from "./features/clock/clock.ts";
import { commandsFeature } from "./features/commands/commands.ts";
import { contentFeature } from "./features/content/content.ts";
import { cursorFeature } from "./features/cursor/cursor.ts";
import { editingFeature } from "./features/editing/editing.ts";
import { expansionFeature } from "./features/expansion/expansion.ts";
import { focusFeature } from "./features/focus/focus.ts";
import { followFeature } from "./features/follow/follow.ts";
import { hierarchyFeature } from "./features/hierarchy/hierarchy.ts";
import { historyFeature } from "./features/history/history.ts";
import { layoutFeature, standardLayoutsFeature } from "./features/layout/layout.ts";
import { markersFeature } from "./features/markers/markers.ts";
import { overlaysFeature } from "./features/overlays/overlays.ts";
import { intervalsFeature, pointsFeature, tracksFeature } from "./features/records/records.ts";
import { selectionFeature } from "./features/selection/selection.ts";
import { snappingFeature } from "./features/snapping/snapping.ts";
import { viewFeature } from "./features/view/view.ts";
import { viewportFeature } from "./features/viewport/viewport.ts";
import { visibilityFeature } from "./features/visibility/visibility.ts";
import { clipboardCommandsFeature } from "./integrations/clipboard-commands.ts";
import { clockHorizonFeature } from "./integrations/clock-horizon.ts";
import { clockOverlayFeature } from "./integrations/clock-overlay.ts";
import { cursorOverlayFeature } from "./integrations/cursor-overlay.ts";
import { cursorSnapsFeature } from "./integrations/cursor-snaps.ts";
import { editingCommandsFeature } from "./integrations/editing-commands.ts";
import { editingViewFeature } from "./integrations/editing-view.ts";
import { expansionCommandsFeature } from "./integrations/expansion-commands.ts";
import { historyCommandsFeature } from "./integrations/history-commands.ts";
import { layoutSelectionFeature } from "./integrations/layout-selection.ts";
import { markerOverlaysFeature } from "./integrations/marker-overlays.ts";
import { markerSnapsFeature } from "./integrations/marker-snaps.ts";
import { selectionOverlayFeature } from "./integrations/selection-overlay.ts";
import { snapOverlaysFeature } from "./integrations/snap-overlays.ts";
import { standardSnapsFeature } from "./integrations/standard-snaps.ts";
import { viewportCommandsFeature } from "./integrations/viewport-commands.ts";

/** The generic types of records. */
export type GenericRecordFeatures = {
  readonly tracks: typeof tracksFeature;
  readonly intervals: typeof intervalsFeature;
  readonly points: typeof pointsFeature;
};

/**
 * Lists the features declaring generic types of records: `track`, `interval` and `point`.
 *
 * @returns The features, by name.
 */
export const genericRecordFeatures = (): GenericRecordFeatures => ({
  tracks: tracksFeature,
  intervals: intervalsFeature,
  points: pointsFeature,
});

/**
 * The features of a typical viewer, in the order they depend on each other.
 *
 * @remarks A type alias rather than an interface, so that it has an implicit index signature.
 */
export type ViewerFeatures = {
  readonly content: typeof contentFeature;
  readonly visibility: typeof visibilityFeature;
  readonly hierarchy: typeof hierarchyFeature;
  readonly expansion: typeof expansionFeature;
  readonly viewport: typeof viewportFeature;
  readonly layout: typeof layoutFeature;
  readonly standardLayouts: typeof standardLayoutsFeature;
  readonly view: typeof viewFeature;
  readonly selection: typeof selectionFeature;
  readonly focus: typeof focusFeature;
  readonly cursor: typeof cursorFeature;
  readonly markers: typeof markersFeature;
  readonly overlays: typeof overlaysFeature;
  readonly layoutSelection: typeof layoutSelectionFeature;
  readonly cursorOverlay: typeof cursorOverlayFeature;
  readonly markerOverlays: typeof markerOverlaysFeature;
  readonly selectionOverlay: typeof selectionOverlayFeature;
};

/**
 * Lists the features of a typical viewer, without types of records: for applications that declare all
 * of theirs.
 *
 * @returns The features, by name, ready to spread into a timeline's features with others after them.
 */
export const viewerFeatures = (): ViewerFeatures => ({
  content: contentFeature,
  visibility: visibilityFeature,
  hierarchy: hierarchyFeature,
  expansion: expansionFeature,
  viewport: viewportFeature,
  layout: layoutFeature,
  standardLayouts: standardLayoutsFeature,
  view: viewFeature,
  selection: selectionFeature,
  focus: focusFeature,
  cursor: cursorFeature,
  markers: markersFeature,
  overlays: overlaysFeature,
  layoutSelection: layoutSelectionFeature,
  cursorOverlay: cursorOverlayFeature,
  markerOverlays: markerOverlaysFeature,
  selectionOverlay: selectionOverlayFeature,
});

/** The features of a typical viewer, with generic types of records. */
export type StandardTimelineFeatures = GenericRecordFeatures & ViewerFeatures;

/**
 * Lists the features of a typical read-only timeline: generic types of records, and those of
 * {@link viewerFeatures}.
 *
 * @returns The features, by name.
 *
 * @example
 * ```ts
 * const timeline = createTimeline({
 *   features: timelineFeatures({ ...standardTimelineFeatures(), recordings: recordingsFeature }),
 *   tracks,
 *   items,
 * });
 * ```
 */
export const standardTimelineFeatures = (): StandardTimelineFeatures => ({
  ...genericRecordFeatures(),
  ...viewerFeatures(),
});

/** The features of a live timeline. */
export type LiveTimelineFeatures = {
  readonly clock: typeof clockFeature;
  readonly follow: typeof followFeature;
  readonly clockOverlay: typeof clockOverlayFeature;
  readonly clockHorizon: typeof clockHorizonFeature;
};

/**
 * Lists the features of a live timeline, to add to those of a viewer: a clock, following it, drawing the
 * current time, and open items that extend to it.
 *
 * @returns The features, by name.
 */
export const liveTimelineFeatures = (): LiveTimelineFeatures => ({
  clock: clockFeature,
  follow: followFeature,
  clockOverlay: clockOverlayFeature,
  clockHorizon: clockHorizonFeature,
});

/** The features summarizing hidden tracks. */
export type AggregationFeatures = {
  readonly aggregation: typeof aggregationFeature;
  readonly standardAggregations: typeof standardAggregationsFeature;
};

/**
 * Lists the features summarizing hidden tracks, to add to those of a viewer, with the built-in ways to.
 *
 * @returns The features, by name.
 */
export const aggregationFeatures = (): AggregationFeatures => ({
  aggregation: aggregationFeature,
  standardAggregations: standardAggregationsFeature,
});

/** The features of an edited timeline. */
export type EditableTimelineFeatures = {
  readonly editing: typeof editingFeature;
  readonly editingView: typeof editingViewFeature;
  readonly snapping: typeof snappingFeature;
  readonly standardSnaps: typeof standardSnapsFeature;
  readonly cursorSnaps: typeof cursorSnapsFeature;
  readonly markerSnaps: typeof markerSnapsFeature;
  readonly snapOverlays: typeof snapOverlaysFeature;
};

/**
 * Lists the features of an edited timeline, to add to those of a viewer: editing, by pointers and keys,
 * and snapping to items, ticks, the cursor and markers.
 *
 * @returns The features, by name.
 * @remarks Items are edited as their types say: `genericEditingFeature` says it of the generic ones.
 */
export const editableTimelineFeatures = (): EditableTimelineFeatures => ({
  editing: editingFeature,
  editingView: editingViewFeature,
  snapping: snappingFeature,
  standardSnaps: standardSnapsFeature,
  cursorSnaps: cursorSnapsFeature,
  markerSnaps: markerSnapsFeature,
  snapOverlays: snapOverlaysFeature,
});

/** The commands of a viewer. */
export type CommandFeatures = {
  readonly commands: typeof commandsFeature;
  readonly viewportCommands: typeof viewportCommandsFeature;
  readonly expansionCommands: typeof expansionCommandsFeature;
};

/**
 * Lists the features giving a viewer commands, to add to its own: those that zoom, fit, select nothing,
 * expand and collapse.
 *
 * @returns The features, by name.
 */
export const commandFeatures = (): CommandFeatures => ({
  commands: commandsFeature,
  viewportCommands: viewportCommandsFeature,
  expansionCommands: expansionCommandsFeature,
});

/** The features of an editor. */
export type EditorFeatures = {
  readonly history: typeof historyFeature;
  readonly clipboard: typeof clipboardFeature;
  readonly editingCommands: typeof editingCommandsFeature;
  readonly historyCommands: typeof historyCommandsFeature;
  readonly clipboardCommands: typeof clipboardCommandsFeature;
};

/**
 * Lists the features of an editor, to add to those of an edited timeline and to {@link commandFeatures}:
 * history, the clipboard, and the commands of both and of editing.
 *
 * @returns The features, by name.
 * @remarks Items are copied as their types say: `genericClipboardFeature` says it of the generic ones.
 */
export const editorFeatures = (): EditorFeatures => ({
  history: historyFeature,
  clipboard: clipboardFeature,
  editingCommands: editingCommandsFeature,
  historyCommands: historyCommandsFeature,
  clipboardCommands: clipboardCommandsFeature,
});
