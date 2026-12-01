import type { ReactNode } from "react";

import { formatTimecode } from "@timeline/core";

import { FORMAT, type MediaItem } from "./project.ts";
import { getLevel, paintFrame } from "./renderers.tsx";

/**
 * @param item - An item.
 * @param frame - A frame.
 * @returns Whether it is on at that frame.
 */
const isOn = ({ data }: MediaItem, frame: number): boolean =>
  frame >= data.position && frame < data.position + data.duration;

/**
 * Shows what is at a frame: the upper video, captions, and sound levels.
 *
 * @param props - The items, the order of tracks, and the frame.
 * @returns The monitor.
 */
export const Monitor = ({
  items,
  trackIds,
  frame,
}: {
  readonly items: readonly MediaItem[];
  readonly trackIds: readonly string[];
  readonly frame: number;
}): ReactNode => {
  const on = items.filter((item) => isOn(item, frame));
  const [video] = on
    .filter((item) => item.type === "videoClip")
    .toSorted((left, right) => trackIds.indexOf(left.trackId) - trackIds.indexOf(right.trackId));
  const captions = on.filter((item) => item.type === "caption");
  const source = video === undefined ? 0 : frame - video.data.position + video.data.sourceOffset;

  return (
    <div className="monitor">
      <div
        className="picture"
        style={{
          background: video === undefined ? "#000" : paintFrame(video.data.assetId, source),
        }}
      >
        {video !== undefined && (
          <small>
            {video.data.name} · {formatTimecode(source, FORMAT)}
          </small>
        )}
        <p>{captions.map(({ data }) => data.text).join(" — ")}</p>
      </div>
      <div className="levels">
        {trackIds.map((trackId) => {
          const sound = on.find((item) => item.trackId === trackId && item.type === "audioClip");
          if (sound?.type !== "audioClip") return null;

          const { assetId, position, sourceOffset } = sound.data;

          return (
            <meter
              key={trackId}
              aria-label={`Level of ${trackId}`}
              value={getLevel(assetId, frame - position + sourceOffset)}
            />
          );
        })}
      </div>
    </div>
  );
};
