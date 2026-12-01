import type { CSSProperties, ReactNode } from "react";

import { useTimelineSelector } from "@timeline/react";

import type { DrawnTimeline, TimelineViewProps } from "./types.ts";

const readOverlays = (timeline: DrawnTimeline) => timeline.getViewOverlays();

/**
 * Draws the overlays of a layer. It is drawn again apart from the items: a cursor can move on every
 * frame.
 *
 * @param props - The timeline, the layer, and what draws an overlay.
 * @returns The overlays.
 */
export const Overlays = ({
  timeline,
  layer,
  renderOverlay,
}: Pick<TimelineViewProps, "timeline" | "renderOverlay"> & {
  readonly layer: "background" | "foreground";
}): ReactNode => {
  const overlays = useTimelineSelector(timeline, readOverlays);
  const layout = useTimelineSelector(timeline, (current) => current.getLayoutModel());

  return (
    <div className="tl-overlays" data-layer={layer} aria-hidden>
      {overlays.map((view) => {
        const { overlay, key } = view;
        if (overlay.layer !== layer) return null;

        const row =
          overlay.trackId === undefined ? undefined : layout.rowsByTrack.get(overlay.trackId);
        // Its track is not shown.
        if (overlay.trackId !== undefined && row === undefined) return null;

        const style: CSSProperties = {
          transform: `translateX(${view.x}px)`,
          width: overlay.kind === "range" ? view.width : undefined,
          top: row?.top ?? 0,
          height: row?.height ?? "100%",
        };

        return (
          <div
            key={key}
            className="tl-overlay"
            data-kind={overlay.kind}
            data-role={overlay.role}
            style={style}
          >
            {renderOverlay === undefined
              ? overlay.label !== undefined && (
                  <span className="tl-overlay-label">{overlay.label}</span>
                )
              : renderOverlay({ view })}
          </div>
        );
      })}
    </div>
  );
};
