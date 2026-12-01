import type { ReactNode } from "react";

import { useTimelineSelector } from "@timeline/react";

import type { DrawnTimeline } from "./types.ts";

const readTicks = (timeline: DrawnTimeline) => timeline.getTicks();
const readScale = (timeline: DrawnTimeline) => timeline.getTimeScale();

/**
 * Draws the time axis.
 *
 * @param props - The timeline, and what a press does.
 * @returns The axis.
 */
export const TimeAxis = ({
  timeline,
  onPress,
}: {
  readonly timeline: DrawnTimeline;
  readonly onPress: ((time: number) => void) | undefined;
}): ReactNode => {
  const ticks = useTimelineSelector(timeline, readTicks);
  const scale = useTimelineSelector(timeline, readScale);

  return (
    <div
      className="tl-axis"
      aria-hidden
      data-pressable={onPress === undefined ? undefined : ""}
      onPointerDown={(event) => {
        if (scale === undefined || event.button !== 0) return;

        onPress?.(scale.toTime(event.clientX - event.currentTarget.getBoundingClientRect().left));
      }}
    >
      {scale !== undefined &&
        ticks.map(({ time, label, level }) => (
          <div
            key={time}
            className="tl-tick"
            data-level={level}
            style={{ transform: `translateX(${scale.toX(time)}px)` }}
          >
            {level === "major" && <span className="tl-tick-label">{label}</span>}
          </div>
        ))}
    </div>
  );
};

/**
 * Draws lines at the major ticks, below the items.
 *
 * @param props - The timeline.
 * @returns The lines.
 */
export const GridLines = ({ timeline }: { readonly timeline: DrawnTimeline }): ReactNode => {
  const ticks = useTimelineSelector(timeline, readTicks);
  const scale = useTimelineSelector(timeline, readScale);

  return (
    <div className="tl-grid" aria-hidden>
      {scale !== undefined &&
        ticks
          .filter(({ level }) => level === "major")
          .map(({ time }) => (
            <div
              key={time}
              className="tl-grid-line"
              style={{ transform: `translateX(${scale.toX(time)}px)` }}
            />
          ))}
    </div>
  );
};
