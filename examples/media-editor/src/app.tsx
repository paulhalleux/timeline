import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import {
  createFrameAdapter,
  editableTimelineFeatures,
  formatTimecode,
  historyFeature,
  parseTimecode,
  sizingFeature,
  timelineFeatures,
  viewerFeatures,
} from "@timeline/core";
import { useTimeline, useTimelineSelector } from "@timeline/react";
import { TimelineView } from "@timeline/ui";

import { mediaFeature } from "./media.ts";
import { Monitor } from "./monitor.tsx";
import { Player } from "./player.ts";
import { FORMAT, items, tracks } from "./project.ts";
import { AudioClip, CaptionBar, VideoClip } from "./renderers.tsx";

const features = timelineFeatures({
  ...viewerFeatures(),
  ...editableTimelineFeatures(),
  sizing: sizingFeature,
  history: historyFeature,
  media: mediaFeature,
});
const adapter = createFrameAdapter(FORMAT);
const player = new Player(FORMAT.frameRate);

export const App = (): ReactNode => {
  const { frame, playing } = useSyncExternalStore(player.subscribe, player.getState);
  const [message, setMessage] = useState("");

  const timeline = useTimeline({
    features,
    tracks,
    items,
    contentOwner: "timeline",
    timeAdapter: adapter,
    // The player says where it is: the timeline only asks it to seek.
    state: { cursor: frame },
    onCursorChange: (time) => {
      if (time !== null) player.seek(time);
    },
    rangeLimits: { min: -60 },
  });

  const held = useTimelineSelector(timeline, (current) => current.getItems());
  const extent = useTimelineSelector(timeline, (current) => current.getContentExtent());
  const selection = useTimelineSelector(timeline, (current) => current.getSelection().items);
  const history = useTimelineSelector(timeline, (current) => current.getHistory());
  const snapping = useTimelineSelector(timeline, (current) => current.isSnapping());
  const preview = useTimelineSelector(timeline, (current) => current.getEditPreview());

  const duration = extent?.end ?? 0;
  useEffect(() => player.setDuration(duration), [duration]);
  useEffect(
    () =>
      timeline.subscribeRefusals(({ diagnostics }) => {
        setMessage(diagnostics[0]?.message ?? "");
      }),
    [timeline],
  );
  // What plays stays in sight.
  useEffect(() => {
    if (playing) timeline.revealRange({ start: frame, end: frame + 1 });
  }, [timeline, playing, frame]);

  const split = (): void => {
    const under = held
      .filter(
        ({ id, data }) =>
          timeline.canEditItem(id, "split") &&
          frame > data.position &&
          frame < data.position + data.duration,
      )
      .map(({ id }) => id);
    const targets = selection.length === 0 ? under : under.filter((id) => selection.includes(id));

    timeline.batch(() => {
      for (const id of targets) timeline.splitItem(id, frame);
    });
  };
  const togglePlaying = (): void => {
    if (playing) player.pause();
    else player.play();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLInputElement) return;

      const isCommand = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (isCommand && key === "z") {
        if (event.shiftKey) timeline.redo();
        else timeline.undo();
      } else if (isCommand) return;
      else if (key === "k") togglePlaying();
      else if (key === "s") split();
      else if (key === "backspace" || key === "delete") timeline.removeItems(selection);
      else if (key === "," || key === ".") timeline.setCursor(frame + (key === "," ? -1 : 1));
      else return;

      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <main>
      <section className="program">
        <Monitor items={held} trackIds={tracks.map(({ id }) => id)} frame={frame} />
      </section>
      <section>
        <header>
          <button type="button" onClick={togglePlaying}>
            {playing ? "Pause" : "Play"}
          </button>
          <form
            key={formatTimecode(frame, FORMAT)}
            onSubmit={(event) => {
              event.preventDefault();
              const typed = new FormData(event.currentTarget).get("timecode");
              const found = typeof typed === "string" ? parseTimecode(typed, FORMAT) : undefined;
              if (found === undefined) setMessage("There is no such timecode.");
              else timeline.setCursor(found);
            }}
          >
            <input
              name="timecode"
              aria-label="Timecode"
              defaultValue={formatTimecode(frame, FORMAT)}
              size={11}
            />
          </form>
          <button type="button" onClick={split}>
            Split
          </button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={() => timeline.removeItems(selection)}
          >
            Delete
          </button>
          <button
            type="button"
            disabled={history.past.length === 0}
            onClick={() => timeline.undo()}
          >
            Undo {history.past.at(-1)?.label}
          </button>
          <button
            type="button"
            disabled={history.future.length === 0}
            onClick={() => timeline.redo()}
          >
            Redo {history.future.at(-1)?.label}
          </button>
          <button
            type="button"
            aria-pressed={snapping}
            onClick={() => timeline.setSnapping(!snapping)}
          >
            Snap
          </button>
          <button type="button" onClick={() => timeline.fitToContent()}>
            Fit
          </button>
          <output>
            {held.length} clips and captions · {formatTimecode(duration, FORMAT)} ·{" "}
            <span role="status">{preview?.diagnostics[0]?.message ?? message}</span>
          </output>
        </header>
        <TimelineView
          timeline={timeline}
          label="Sequence"
          headerWidth={110}
          getTrackLabel={({ data }) => data.name}
          getItemLabel={(item) => (item.type === "caption" ? item.data.text : item.data.name)}
          itemRenderers={{ videoClip: VideoClip, audioClip: AudioClip, caption: CaptionBar }}
          onAxisPress={(time) => timeline.setCursor(time)}
        />
      </section>
      <footer>
        <p>
          K plays, S splits at the playhead, , and . step a frame, Delete removes, Cmd/Ctrl + Z
          undoes. Drag clips to move them, their ends to trim them; Alt to not snap.
        </p>
      </footer>
    </main>
  );
};
