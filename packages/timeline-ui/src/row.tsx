import { memo, type NamedExoticComponent, type ReactNode, useCallback } from "react";

import { type FocusTarget, isSameShallow, type TrackRow, type ViewItem } from "@timeline/core";
import { useTimelineSelector } from "@timeline/react";

import { ResizeHandle } from "./resize-handle.tsx";
import type { DrawnTimeline, TimelineViewProps, ViewStyle } from "./types.ts";

/** What draws the content of rows. */
export type RowRenderers = Pick<
  TimelineViewProps,
  "itemRenderers" | "trackRenderers" | "getItemLabel" | "getTrackLabel"
>;

/**
 * @param prefix - Prefix of the ids of a view.
 * @param target - A track or an item.
 * @returns Id of its element.
 */
export const getElementId = (prefix: string, { kind, id }: FocusTarget): string =>
  `${prefix}-${kind}-${id}`;

/**
 * @param timeline - The timeline.
 * @param label - Name of an item.
 * @param view - The item.
 * @returns What assistive technologies say of it: its name, and its time.
 */
const describeItem = (timeline: DrawnTimeline, label: string, { extent }: ViewItem): string => {
  const adapter = timeline.getTimeAdapter();
  if (extent.kind === "point") return `${label}, at ${adapter.format(extent.start)}`;

  const end = extent.kind === "open" ? "ongoing" : `to ${adapter.format(extent.end)}`;

  return `${label}, from ${adapter.format(extent.start)} ${end}`;
};

/** An item. */
const Item = memo(function Item({
  timeline,
  view,
  focused,
  prefix,
  itemRenderers,
  getItemLabel,
}: Pick<RowRenderers, "itemRenderers" | "getItemLabel"> & {
  readonly timeline: DrawnTimeline;
  readonly view: ViewItem;
  readonly focused: boolean;
  readonly prefix: string;
}): ReactNode {
  const { id, item, extent } = view;
  const selected = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.isItemSelected(id), [id]),
  );
  const flags = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.getItemFlags(id), [id]),
  );
  const canGrab = useTimelineSelector(
    timeline,
    useCallback(
      (current: DrawnTimeline) => ({
        body: current.canGrabItem(id, "body"),
        start: current.canGrabItem(id, "start"),
        end: current.canGrabItem(id, "end"),
      }),
      [id],
    ),
    isSameShallow,
  );
  const label = getItemLabel?.(item) ?? id;
  const render = itemRenderers?.[item.type];
  const isPoint = extent.kind === "point";
  const style: ViewStyle = {
    "--tl-inset-start": `${view.insetStart}px`,
    "--tl-inset-end": `${view.insetEnd}px`,
    transform: `translate(${view.x}px, ${view.top}px)`,
    width: isPoint ? 0 : view.width,
    height: view.height,
    zIndex: view.paintOrder + (focused ? 100_000 : 0),
  };

  return (
    <div
      id={getElementId(prefix, { kind: "item", id })}
      role="gridcell"
      aria-selected={selected}
      aria-label={describeItem(timeline, label, view)}
      className="tl-item"
      data-kind={extent.kind}
      data-role={view.role}
      data-type={item.type}
      data-selected={selected ? "" : undefined}
      data-focused={focused ? "" : undefined}
      data-flags={flags.length === 0 ? undefined : flags.join(" ")}
      data-grab={canGrab.body ? "" : undefined}
      data-clipped-start={view.clippedStart ? "" : undefined}
      data-clipped-end={view.clippedEnd ? "" : undefined}
      style={style}
    >
      {render === undefined ? (
        <div className={isPoint ? "tl-point" : "tl-bar"} title={label}>
          {!isPoint && <span className="tl-bar-label">{label}</span>}
        </div>
      ) : (
        render({ item, view, selected, focused, flags })
      )}
      {canGrab.start && !view.clippedStart && <div className="tl-grip" data-edge="start" />}
      {canGrab.end && !view.clippedEnd && <div className="tl-grip" data-edge="end" />}
    </div>
  );
});

/** Props of {@link Row}. */
interface RowProps extends RowRenderers {
  readonly timeline: DrawnTimeline;
  readonly row: TrackRow;
  /** What keys act on in the row. */
  readonly focused: FocusTarget | undefined;
  readonly prefix: string;
}

/** A track: its header, and the items in the range shown. */
export const Row: NamedExoticComponent<RowProps> = memo(function Row({
  timeline,
  row,
  focused,
  prefix,
  itemRenderers,
  trackRenderers,
  getItemLabel,
  getTrackLabel,
}: RowProps): ReactNode {
  const { track } = row;
  const items = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.getViewItems(track.id), [track.id]),
  );
  const { level, open } = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.getTrackOutline(track.id), [track.id]),
  );
  const selected = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.isTrackSelected(track.id), [track.id]),
  );
  const resizable = useTimelineSelector(
    timeline,
    useCallback((current: DrawnTimeline) => current.canResizeTrack(track.id), [track.id]),
  );
  const label = getTrackLabel?.(track) ?? track.id;
  const render = trackRenderers?.[track.type];

  return (
    <div
      role="row"
      aria-rowindex={row.index + 1}
      aria-level={level + 1}
      aria-expanded={open}
      aria-selected={selected}
      className="tl-row"
      data-selected={selected ? "" : undefined}
      style={{ transform: `translateY(${row.top}px)`, height: row.height }}
    >
      <div
        id={getElementId(prefix, { kind: "track", id: track.id })}
        role="rowheader"
        className="tl-header"
        data-focused={focused?.kind === "track" ? "" : undefined}
        style={{ paddingInlineStart: 8 + level * 16 }}
        onClick={(event) => {
          timeline.setFocused({ kind: "track", id: track.id });
          timeline.selectTrack(track.id, { additive: event.ctrlKey || event.metaKey });
        }}
      >
        {open === undefined ? (
          <span className="tl-disclosure-space" />
        ) : (
          <button
            type="button"
            // Reached with the arrow keys, from the row.
            tabIndex={-1}
            className="tl-disclosure"
            aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
            data-open={open ? "" : undefined}
            // Keys stay with the view.
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              timeline.setTrackOpen(track.id, !open);
            }}
          />
        )}
        {render === undefined ? (
          <span className="tl-header-label">{label}</span>
        ) : (
          render({ track, level, open, selected })
        )}
        {resizable && <ResizeHandle timeline={timeline} row={row} />}
      </div>
      <div role="presentation" className="tl-plot">
        {items.map((view) => (
          <Item
            key={view.id}
            timeline={timeline}
            view={view}
            focused={focused?.kind === "item" && focused.id === view.id}
            prefix={prefix}
            itemRenderers={itemRenderers}
            getItemLabel={getItemLabel}
          />
        ))}
      </div>
    </div>
  );
});
