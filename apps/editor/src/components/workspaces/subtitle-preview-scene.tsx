import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SubtitleCueId, SubtitleDocument, SubtitleTime } from "@subtitle/core";
import { createSubtitleRenderer } from "@subtitle/render-core";
import { SubtitleDomScene } from "@subtitle/render-dom";

const logicalViewport = { width: 1920, height: 1080, pixelRatio: 1 } as const;

/** Scales a renderer-neutral subtitle scene into the Player viewport. */
export const SubtitlePreviewScene = ({
  document,
  time,
  onCueClick,
}: {
  readonly document: SubtitleDocument;
  readonly time: SubtitleTime;
  readonly onCueClick: (cueId: SubtitleCueId) => void;
}) => {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const renderer = useMemo(() => createSubtitleRenderer(), []);
  const scene = useMemo(
    () =>
      renderer.createScene({
        document,
        time,
        viewport: logicalViewport,
        settings: { fontScale: 1, safeArea: 0.06 },
      }),
    [document, renderer, time],
  );

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(
    size.width / logicalViewport.width || 0,
    size.height / logicalViewport.height || 0,
  );

  return (
    <div ref={container} className="absolute inset-0 overflow-hidden">
      <div
        className="absolute"
        style={{
          width: logicalViewport.width,
          height: logicalViewport.height,
          left: (size.width - logicalViewport.width * scale) / 2,
          top: (size.height - logicalViewport.height * scale) / 2,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <SubtitleDomScene
          scene={scene}
          onCueClick={(cueId) => onCueClick(cueId as SubtitleCueId)}
        />
      </div>
    </div>
  );
};
