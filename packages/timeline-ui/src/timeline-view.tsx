import { type ReactNode, useCallback, useId, useRef } from "react";

import type { FocusTarget, PlacedItem } from "@timeline/core";
import { type PlotPress, useTimelineSelector, useTimelineViewport } from "@timeline/react";

import { handleKey } from "./keyboard.ts";
import { Overlays } from "./overlays.tsx";
import { getElementId, Row } from "./row.tsx";
import { GridLines, TimeAxis } from "./time-axis.tsx";
import type { DrawnTimeline, TimelineViewProps, ViewStyle } from "./types.ts";

const readRows = (timeline: DrawnTimeline) => timeline.getViewRows();
const readHeight = (timeline: DrawnTimeline) => timeline.getLayoutModel().height;
const readRowCount = (timeline: DrawnTimeline) => timeline.getLayoutModel().rows.length;
const readFocused = (timeline: DrawnTimeline) => timeline.getFocused();

/** How far from a point it is still pressed, in pixels. */
const POINT_SLACK = 8;

/**
 * Finds what a press is on.
 *
 * @param timeline - The timeline.
 * @param press - The press.
 * @returns The item over the others; with Alt held, the one below that selected, so that each press
 * reaches another of those covered.
 */
const findPressed = (
  timeline: DrawnTimeline,
  { time, top, event }: PlotPress,
): PlacedItem | undefined => {
  const scale = timeline.getTimeScale();
  if (scale === undefined) return undefined;

  const slack = scale.toTime(POINT_SLACK) - scale.toTime(0);
  const candidates = timeline
    .getItemsAt(time, top, slack)
    .filter(({ id }) => timeline.isItemSelectable(id));
  if (!event.altKey) return candidates[0];

  const selected = candidates.findIndex(({ id }) => timeline.isItemSelected(id));

  return candidates[(selected + 1) % candidates.length];
};

/**
 * Draws a timeline: a column of headers, a time axis, rows that scroll, and overlays.
 *
 * @typeParam Subject - The timeline's type.
 * @param props - The timeline, and what draws its content.
 * @returns The view.
 * @remarks It is a grid for assistive technologies, with one stop for Tab: arrows go through tracks and
 * items, covered or out of sight; Enter or Space selects; `+`, `-`, `0` and `f` zoom in, out, to the
 * content, and to what is selected. With a pointer, Alt-click goes through the items covered.
 */
export function TimelineView<Subject>(props: TimelineViewProps<Subject>): ReactNode;

// The implementation draws any records: the signature above types what draws them.
export function TimelineView({
  timeline,
  label,
  itemRenderers,
  trackRenderers,
  getItemLabel,
  getTrackLabel,
  renderOverlay,
  onAxisPress,
  headerWidth = 220,
  axisHeight = 32,
  className,
}: TimelineViewProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const prefix = useId();

  const onPress = useCallback(
    (press: PlotPress) => {
      const pressed = findPressed(timeline, press);
      const { ctrlKey, metaKey } = press.event;

      if (pressed === undefined) timeline.clearSelection();
      else {
        timeline.batch(() => {
          timeline.setFocused({ kind: "item", id: pressed.id });
          timeline.selectItem(pressed.id, { additive: ctrlKey || metaKey });
        });
      }
    },
    [timeline],
  );
  useTimelineViewport(timeline, ref, { insetLeft: headerWidth, insetTop: axisHeight, onPress });

  const rows = useTimelineSelector(timeline, readRows);
  const height = useTimelineSelector(timeline, readHeight);
  const rowCount = useTimelineSelector(timeline, readRowCount);
  const focused = useTimelineSelector(timeline, readFocused);
  const focusedTrack =
    focused?.kind === "item"
      ? timeline.getContentModel().itemsById.get(focused.id)?.trackId
      : focused?.id;
  const getFocusedIn = (trackId: string): FocusTarget | undefined =>
    trackId === focusedTrack ? focused : undefined;

  const style: ViewStyle = {
    "--tl-header-width": `${headerWidth}px`,
    "--tl-axis-height": `${axisHeight}px`,
  };

  return (
    <div
      ref={ref}
      role="treegrid"
      aria-label={label}
      aria-rowcount={rowCount}
      aria-multiselectable
      aria-activedescendant={focused && getElementId(prefix, focused)}
      tabIndex={0}
      className={className === undefined ? "tl-root" : `tl-root ${className}`}
      style={style}
      onKeyDown={(event) => handleKey(timeline, event)}
      onFocus={(event) => {
        if (event.target === event.currentTarget && timeline.getFocused() === undefined) {
          timeline.moveFocus("first");
        }
      }}
    >
      <div className="tl-top" role="presentation">
        <div className="tl-corner" />
        <TimeAxis timeline={timeline} onPress={onAxisPress} />
      </div>
      <div className="tl-body" role="presentation" style={{ height }}>
        <GridLines timeline={timeline} />
        <Overlays timeline={timeline} layer="background" renderOverlay={renderOverlay} />
        {rows.map((row) => (
          <Row
            key={row.track.id}
            timeline={timeline}
            row={row}
            focused={getFocusedIn(row.track.id)}
            prefix={prefix}
            itemRenderers={itemRenderers}
            trackRenderers={trackRenderers}
            getItemLabel={getItemLabel}
            getTrackLabel={getTrackLabel}
          />
        ))}
        <Overlays timeline={timeline} layer="foreground" renderOverlay={renderOverlay} />
      </div>
    </div>
  );
}
