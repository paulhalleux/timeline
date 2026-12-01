import { type ReactNode, useMemo, useState } from "react";

import {
  type AggregateData,
  aggregationFeatures,
  editableTimelineFeatures,
  elapsedMilliseconds,
  genericEditingFeature,
  type OverlapPolicy,
  sizingFeature,
  standardTimelineFeatures,
  timelineFeatures,
  type TimelineItem,
  type TimelineMarker,
  type TimelineSelection,
  type TrackLayout,
} from "@timeline/core";
import { useTimeline, useTimelineSelector } from "@timeline/react";
import { TimelineView } from "@timeline/ui";

import {
  createLargeData,
  type Interval,
  items,
  OBSERVED_UNTIL,
  type Point,
  type Track,
  tracks,
} from "./data.ts";

type Aggregate = TimelineItem<"aggregate", AggregateData>;

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...aggregationFeatures(),
  sizing: sizingFeature,
});
const editableFeatures = timelineFeatures({
  ...features,
  ...editableTimelineFeatures(),
  genericEditing: genericEditingFeature,
});
const adapter = elapsedMilliseconds();

const POLICIES: Readonly<Record<string, OverlapPolicy>> = {
  overlay: { mode: "overlay" },
  stack: { mode: "stack", laneHeight: 24, laneGap: 2 },
  share: { mode: "share", laneGap: 2 },
  component: { mode: "share", allocation: "component", laneGap: 2 },
  cascade: { mode: "cascade", offset: 8 },
  fixed: { mode: "fixed", laneCount: 2, laneGap: 2 },
};

const markers: readonly TimelineMarker[] = [
  { id: "freeze", time: 30 * 60_000, label: "Code freeze" },
];

const getTrackLayout = (track: Track): Partial<TrackLayout> => ({
  height: track.data.parentId === "overlap" ? 64 : 30,
  padding: { top: 2, bottom: 2 },
  overlap: POLICIES[track.id] ?? { mode: "stack", laneHeight: 24, laneGap: 2 },
});

const getItemLabel = (item: Interval | Point | Aggregate) =>
  item.type === "aggregate" ? "Summary" : (item.data.label ?? item.id);

const getTrackLabel = (track: Track) => track.data.label;

const EMPTY: TimelineSelection = { tracks: [], items: [] };

/** A pipeline execution, whose selection and cursor the application owns. */
const Execution = (): ReactNode => {
  const [selection, setSelection] = useState(EMPTY);
  const [cursor, setCursor] = useState<number | null>(12 * 60_000);
  const [openEnd, setOpenEnd] = useState(OBSERVED_UNTIL);

  const timeline = useTimeline({
    features,
    tracks,
    items,
    timeAdapter: adapter,
    openEnd,
    markers,
    rangeLimits: { min: -10 * 60_000, max: 120 * 60_000 },
    getTrackParent: (track) => track.data.parentId,
    getTrackLayout,
    getItemLayout: ({ id }) =>
      id === "window"
        ? { role: "background" }
        : { lane: id.endsWith("a") || id.endsWith("d") ? 0 : 1 },
    state: { selection, cursor },
    onSelectionChange: setSelection,
    onCursorChange: setCursor,
  });

  return (
    <section>
      <header>
        <h2>Execution</h2>
        <button type="button" onClick={() => timeline.expandAll()}>
          Expand all
        </button>
        <button type="button" onClick={() => timeline.collapseAll()}>
          Collapse all
        </button>
        <button type="button" onClick={() => timeline.fitToContent()}>
          Fit
        </button>
        <button type="button" onClick={() => setOpenEnd((end) => end + 2 * 60_000)}>
          Observe 2 more minutes
        </button>
        <output>
          {cursor === null ? "No cursor" : `Cursor at ${adapter.format(cursor)}`}
          {" · "}
          {selection.items.length === 0
            ? "Nothing selected"
            : `Selected: ${selection.items.join(", ")}`}
        </output>
      </header>
      <TimelineView
        timeline={timeline}
        label="Execution of the release pipeline"
        getItemLabel={getItemLabel}
        getTrackLabel={getTrackLabel}
        onAxisPress={(time) => timeline.setCursor(time)}
      />
    </section>
  );
};

/** A large timeline, whose state and records are its own: they are edited in place. */
const Large = ({ itemCount }: { readonly itemCount: number }): ReactNode => {
  const data = useMemo(() => createLargeData(500, itemCount), [itemCount]);
  const [edits, setEdits] = useState(0);
  const timeline = useTimeline({
    features: editableFeatures,
    ...data,
    contentOwner: "timeline",
    onContentChange: () => setEdits((count) => count + 1),
    timeAdapter: adapter,
    getTrackParent: (track) => track.data.parentId,
    defaultTrackLayout: {
      height: 26,
      overlap: { mode: "share", allocation: "component", minLaneHeight: 14, laneGap: 1 },
    },
  });
  const selected = useTimelineSelector(timeline, (current) => current.getSelection().items.length);

  return (
    <section>
      <header>
        <h2>{itemCount.toLocaleString("en")} items on 500 tracks</h2>
        <button type="button" onClick={() => timeline.collapseAll()}>
          Collapse all
        </button>
        <button type="button" onClick={() => timeline.expandAll()}>
          Expand all
        </button>
        <button
          type="button"
          onClick={() => {
            timeline.expandTo("t437");
            timeline.scrollToTrack("t437", "center");
          }}
        >
          Go to track 438
        </button>
        <output>
          {selected} selected · {edits} edits
        </output>
      </header>
      <TimelineView
        timeline={timeline}
        label="Large timeline"
        getItemLabel={getItemLabel}
        getTrackLabel={getTrackLabel}
      />
    </section>
  );
};

export const App = (): ReactNode => {
  const [itemCount, setItemCount] = useState(10_000);

  return (
    <main>
      <Execution />
      <Large key={itemCount} itemCount={itemCount} />
      <footer>
        {[1_000, 10_000, 100_000].map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={count === itemCount}
            onClick={() => setItemCount(count)}
          >
            {count.toLocaleString("en")} items
          </button>
        ))}
        <p>
          Drag to pan, pinch or Ctrl/Cmd + wheel to zoom, Alt-click to reach covered items. Arrows
          move, Space selects, + − 0 zoom.
        </p>
      </footer>
    </main>
  );
};
