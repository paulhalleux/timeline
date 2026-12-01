import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import {
  commandFeatures,
  createFrameAdapter,
  type CursorApi,
  editableTimelineFeatures,
  editorFeatures,
  formatTimecode,
  parseTimecode,
  sizingFeature,
  type TimelineCommand,
  type TimelineCore,
  timelineFeatures,
  viewerFeatures,
} from "@timeline/core";
import { useTimeline, useTimelineSelector, useTimelineShortcuts } from "@timeline/react";
import { CommandButton, TimelineView } from "@timeline/ui";

import { mediaFeature } from "./media.ts";
import { Monitor } from "./monitor.tsx";
import { Player } from "./player.ts";
import { FORMAT, items, tracks } from "./project.ts";
import { AudioClip, CaptionBar, VideoClip } from "./renderers.tsx";

const features = timelineFeatures({
  ...viewerFeatures(),
  ...editableTimelineFeatures(),
  ...commandFeatures(),
  ...editorFeatures(),
  sizing: sizingFeature,
  media: mediaFeature,
});
const adapter = createFrameAdapter(FORMAT);
const player = new Player(FORMAT.frameRate);

/** What people do with the player, beside what the timeline does. */
const commands: readonly TimelineCommand<TimelineCore & CursorApi>[] = [
  {
    id: "player.toggle",
    label: "Play or pause",
    keys: ["K", "Space"],
    execute: () => {
      if (player.getState().playing) player.pause();
      else player.play();
    },
  },
  {
    id: "player.back",
    label: "One frame back",
    keys: [","],
    execute: (timeline) => timeline.setCursor((timeline.getCursor() ?? 0) - 1),
  },
  {
    id: "player.forward",
    label: "One frame forward",
    keys: ["."],
    execute: (timeline) => timeline.setCursor((timeline.getCursor() ?? 0) + 1),
  },
];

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
    commands,
    rangeLimits: { min: -60 },
  });

  const held = useTimelineSelector(timeline, (current) => current.getItems());
  const extent = useTimelineSelector(timeline, (current) => current.getContentExtent());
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

  useTimelineShortcuts(timeline);

  return (
    <main>
      <section className="program">
        <Monitor items={held} trackIds={tracks.map(({ id }) => id)} frame={frame} />
      </section>
      <section>
        <header>
          <CommandButton timeline={timeline} id="player.toggle">
            {playing ? "Pause" : "Play"}
          </CommandButton>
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
          <CommandButton timeline={timeline} id="edit.split" />
          <CommandButton timeline={timeline} id="edit.delete" />
          <CommandButton timeline={timeline} id="clipboard.copy" />
          <CommandButton timeline={timeline} id="clipboard.paste" />
          <CommandButton timeline={timeline} id="history.undo">
            Undo {history.past.at(-1)?.label}
          </CommandButton>
          <CommandButton timeline={timeline} id="history.redo">
            Redo {history.future.at(-1)?.label}
          </CommandButton>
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
          K plays, S splits at the playhead, , and . step a frame, Delete removes, Cmd/Ctrl + C and
          V copy and paste at the playhead, Cmd/Ctrl + Z undoes. Drag clips to move them, their ends
          to trim them; Alt to not snap.
        </p>
      </footer>
    </main>
  );
};
