import { type ReactNode, useMemo } from "react";

import type { TimelineItem } from "@timeline/core";
import type { ItemRendererProps } from "@timeline/ui";

import type { CaptionData, ClipData } from "./media.ts";
import { ASSETS } from "./project.ts";

/** Least width of a thumbnail, in pixels. */
const THUMBNAIL = 72;
/** Distance between samples of a waveform, in pixels. */
const SAMPLE = 3;

/**
 * Draws a frame of a synthetic video.
 *
 * @param assetId - The asset.
 * @param frame - One of its frames.
 * @returns What paints it, as CSS.
 */
export const paintFrame = (assetId: string, frame: number): string => {
  const hue = ASSETS[assetId]?.hue ?? 0;
  const phase = frame / 90;
  const x = 50 + 40 * Math.sin(phase * 2.1);
  const y = 55 + 25 * Math.cos(phase * 1.3);

  return `radial-gradient(circle at ${x}% ${y}%, hsl(${hue + 40} 85% 72%), transparent 34%), linear-gradient(${phase * 30}deg, hsl(${hue} 55% 22%), hsl(${hue + 25} 55% 46%))`;
};

/**
 * Computes a sample of a synthetic sound.
 *
 * @param assetId - The asset.
 * @param frame - One of its frames.
 * @returns Its level, from 0 to 1.
 */
export const getLevel = (assetId: string, frame: number): number => {
  const seed = ASSETS[assetId]?.hue ?? 0;
  const beat = Math.abs(Math.sin(frame / 7 + seed)) ** 3;
  const phrase = 0.5 + 0.5 * Math.sin(frame / 61 + seed);
  const grain = Math.abs(Math.sin(frame * 12.9898 + seed) * 43_758.5453) % 1;

  return Math.min(1, 0.08 + 0.6 * beat * phrase + 0.3 * grain * phrase);
};

type ClipProps = ItemRendererProps<TimelineItem<"videoClip" | "audioClip", ClipData>>;

/**
 * Draws a video clip: the thumbnails of what is in sight of it.
 *
 * @param props - The clip.
 * @returns The bar.
 */
export const VideoClip = ({ item: { data }, view: { drawn, width } }: ClipProps): ReactNode => {
  const { assetId, position, sourceOffset } = data;
  const perFrame = width / Math.max(1e-9, drawn.end - drawn.start);
  // Thumbnails are at the same frames of the asset whatever is in sight, and as the clip is trimmed.
  const step = Math.max(1, 2 ** Math.ceil(Math.log2(THUMBNAIL / perFrame)));
  const toSource = (time: number): number => time - position + sourceOffset;
  const first = Math.floor(toSource(drawn.start) / step) * step;
  const count = Math.ceil((toSource(drawn.end) - first) / step);

  return (
    <div className="tl-bar clip video">
      {Array.from({ length: Math.max(0, count) }, (_, index) => {
        const frame = first + index * step;
        const left = (frame - toSource(drawn.start)) * perFrame;

        return (
          <div
            key={frame}
            className="thumbnail"
            style={{ left, width: step * perFrame, background: paintFrame(assetId, frame) }}
          />
        );
      })}
      <span className="tl-bar-label">{data.name}</span>
    </div>
  );
};

/**
 * Draws an audio clip: the waveform of what is in sight of it.
 *
 * @param props - The clip.
 * @returns The bar.
 */
export const AudioClip = ({ item: { data }, view: { drawn, width } }: ClipProps): ReactNode => {
  const { assetId, position, sourceOffset } = data;
  const path = useMemo(() => {
    const samples = Math.max(1, Math.ceil(width / SAMPLE));
    const perSample = (drawn.end - drawn.start) / samples;

    return Array.from({ length: samples }, (_, index) => {
      const frame = Math.floor(drawn.start + index * perSample - position + sourceOffset);
      const level = getLevel(assetId, frame) * 48;

      return `M${index * SAMPLE + 0.5} ${50 - level}v${level * 2}`;
    }).join("");
  }, [assetId, position, sourceOffset, drawn, width]);

  return (
    <div className="tl-bar clip audio">
      <svg preserveAspectRatio="none" viewBox={`0 0 ${Math.max(1, width)} 100`} aria-hidden>
        <path d={path} />
      </svg>
      <span className="tl-bar-label">{data.name}</span>
    </div>
  );
};

/**
 * Draws a caption.
 *
 * @param props - The caption.
 * @returns The bar.
 */
export const CaptionBar = ({
  item: { data },
}: ItemRendererProps<TimelineItem<"caption", CaptionData>>): ReactNode => (
  <div className="tl-bar caption" data-speaker={data.speaker}>
    <span className="tl-bar-label">{data.text}</span>
  </div>
);
