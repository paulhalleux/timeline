import { type ReactNode, useMemo, useState } from "react";

import {
  aggregationFeatures,
  epochMilliseconds,
  liveTimelineFeatures,
  sizingFeature,
  timelineFeatures,
  viewerFeatures,
} from "@timeline/core";
import { createSystemClock, useTimeline, useTimelineSelector } from "@timeline/react";
import { TimelineView } from "@timeline/ui";

import { createItems, findConflicts, type Item, tracks } from "./data.ts";
import { recordersFeature } from "./recorders.ts";
import {
  ConflictsContext,
  MaintenanceBand,
  RecorderHeader,
  RecordingBar,
  ReservationBar,
} from "./renderers.tsx";

const features = timelineFeatures({
  ...viewerFeatures(),
  ...aggregationFeatures(),
  ...liveTimelineFeatures(),
  sizing: sizingFeature,
  recorders: recordersFeature,
});

const clock = createSystemClock({ interval: 250 });
const adapter = epochMilliseconds();
const MINUTE = 60_000;

export const App = (): ReactNode => {
  const [items, setItems] = useState(() => createItems(Date.now()));
  const conflicts = useMemo(() => findConflicts(items), [items]);
  const [start] = useState(Date.now);

  const timeline = useTimeline({
    features,
    tracks,
    items,
    timeAdapter: adapter,
    clock,
    followPosition: 0.4,
    initialState: {
      following: true,
      range: { start: start - 60 * MINUTE, end: start + 90 * MINUTE },
    },
    getTrackParent: (track) => (track.type === "recorder" ? track.data.siteId : undefined),
  });
  const following = useTimelineSelector(timeline, (current) => current.isFollowing());
  const [selectedId] = useTimelineSelector(timeline, (current) => current.getSelection()).items;
  const selected = items.find(({ id }) => id === selectedId);

  /** Asks the server to stop a recording: what it answers is what is shown. */
  const stop = (id: string): void => {
    setItems((previous) =>
      previous.map((item): Item =>
        item.id === id && item.type === "recording"
          ? { ...item, data: { ...item.data, stoppedAt: Date.now() } }
          : item,
      ),
    );
  };

  return (
    <main>
      <section>
        <header>
          <h2>Ingest schedule</h2>
          <button type="button" aria-pressed={following} onClick={() => timeline.goLive()}>
            {following ? "● Live" : "Go live"}
          </button>
          <button type="button" onClick={() => timeline.fitToContent()}>
            Fit
          </button>
          <button type="button" onClick={() => timeline.collapseAll()}>
            Collapse sites
          </button>
          <button type="button" onClick={() => timeline.expandAll()}>
            Expand sites
          </button>
          {selected?.type === "recording" && selected.data.stoppedAt === undefined && (
            <button type="button" onClick={() => stop(selected.id)}>
              Stop “{selected.data.title}”
            </button>
          )}
          <output>
            {conflicts.size === 0 ? "No conflict" : `${conflicts.size} reservation in conflict`}
            {selected !== undefined &&
              selected.type !== "maintenance" &&
              ` · ${selected.data.title}`}
          </output>
        </header>
        <ConflictsContext value={conflicts}>
          <TimelineView
            timeline={timeline}
            label="Recorders"
            headerWidth={190}
            getTrackLabel={({ data }) => data.name}
            getItemLabel={(item) => {
              if (item.type === "aggregate") return "Occupied";
              if (item.type === "maintenance") return "Maintenance";

              const problem = conflicts.has(item.id) ? ", in conflict" : "";

              return `${item.type === "recording" ? "Recording" : "Reservation"}: ${item.data.title}${problem}`;
            }}
            itemRenderers={{
              recording: RecordingBar,
              reservation: ReservationBar,
              maintenance: MaintenanceBand,
            }}
            trackRenderers={{ recorder: RecorderHeader }}
          />
        </ConflictsContext>
      </section>
    </main>
  );
};
