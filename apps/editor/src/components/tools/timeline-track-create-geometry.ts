import type { TimelineApi } from "@ptl/timeline-core";

/** Pixel geometry used to render a drag-to-create range inside a timeline chunk. */
export interface TimelineCreatePreviewGeometry {
  readonly left: number;
  readonly width: number;
}

/** Projects a pointer from translated track-content coordinates into timeline time. */
export const projectTrackPointerToTime = (
  timeline: Pick<TimelineApi, "projectToUnit">,
  clientX: number,
  contentLeft: number,
): number => timeline.projectToUnit(clientX - contentLeft);

/** Projects a timeline range into the translated chunk that owns track content. */
export const createTimelineRangePreview = (
  timeline: Pick<TimelineApi, "projectToChunk" | "unitToPx">,
  start: number,
  end: number,
): TimelineCreatePreviewGeometry => ({
  left: timeline.projectToChunk(Math.min(start, end)),
  width: Math.max(1, timeline.unitToPx(Math.abs(end - start))),
});

/** Whether a pointer moved far enough to intentionally create a timeline item. */
export const exceedsTimelineCreateThreshold = (
  startClientX: number,
  clientX: number,
  thresholdPx = 6,
): boolean => Math.abs(clientX - startClientX) >= thresholdPx;
