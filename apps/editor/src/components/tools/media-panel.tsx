import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";

/** Imported media metadata and waveform extraction status. */
export const MediaPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const media = useStore(subtitle.media);
  if (!media) {
    return <div className="p-3 text-xs text-muted-foreground">No media imported.</div>;
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 overflow-auto p-3 text-xs">
      <dt className="text-muted-foreground">Name</dt>
      <dd className="truncate">{media.name}</dd>
      <dt className="text-muted-foreground">Kind</dt>
      <dd className="capitalize">{media.kind}</dd>
      <dt className="text-muted-foreground">Duration</dt>
      <dd>{(media.durationMs / 1_000).toFixed(2)} s</dd>
      <dt className="text-muted-foreground">Waveform</dt>
      <dd>{media.waveformPeaks?.length ?? 0} samples</dd>
    </dl>
  );
};
