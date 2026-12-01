import { contentFeature } from "./features/content/content.ts";
import { cursorFeature } from "./features/cursor/cursor.ts";
import { expansionFeature } from "./features/expansion/expansion.ts";
import { focusFeature } from "./features/focus/focus.ts";
import { hierarchyFeature } from "./features/hierarchy/hierarchy.ts";
import { layoutFeature, standardLayoutsFeature } from "./features/layout/layout.ts";
import { markersFeature } from "./features/markers/markers.ts";
import { overlaysFeature } from "./features/overlays/overlays.ts";
import { intervalsFeature, pointsFeature, tracksFeature } from "./features/records/records.ts";
import { selectionFeature } from "./features/selection/selection.ts";
import { viewFeature } from "./features/view/view.ts";
import { viewportFeature } from "./features/viewport/viewport.ts";
import { visibilityFeature } from "./features/visibility/visibility.ts";
import { cursorOverlayFeature } from "./integrations/cursor-overlay.ts";
import { layoutSelectionFeature } from "./integrations/layout-selection.ts";
import { markerOverlaysFeature } from "./integrations/marker-overlays.ts";
import { selectionOverlayFeature } from "./integrations/selection-overlay.ts";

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
