import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  aggregationFeatures,
  type ContentUpdate,
  editableTimelineFeatures,
  epochMilliseconds,
  type ItemFlagSource,
  liveTimelineFeatures,
  sizingFeature,
  type Timeline,
  timelineFeatures,
  type TimelineItemOf,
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
  ...editableTimelineFeatures(),
  sizing: sizingFeature,
  recorders: recordersFeature,
});

const clock = createSystemClock({ interval: 250 });
const adapter = epochMilliseconds();
const MINUTE = 60_000;

type Update = ContentUpdate<(typeof tracks)[number], TimelineItemOf<Timeline<typeof features>>>;

/**
 * Asks the server for a change. It has the last word, whatever the timeline let.
 *
 * @param update - The change.
 * @returns Why it refuses, if it does.
 */
const askServer = async ({ changes }: Update): Promise<string | undefined> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 700);
  });

  const isPast = changes.some(
    (change) =>
      change.op === "item.update" &&
      change.item.type === "reservation" &&
      change.item.data.from < Date.now(),
  );

  return isPast ? "The server refused: a reservation cannot start in the past." : undefined;
};

export const App = (): ReactNode => {
  // What the server holds, and what it is asked to.
  const [held, setItems] = useState(() => createItems(Date.now()));
  const [asked, setAsked] = useState<Update | undefined>(undefined);
  const [message, setMessage] = useState("");
  const items = useMemo(
    () => asked?.items.filter((item) => item.type !== "aggregate") ?? held,
    [asked, held],
  );
  const conflicts = useMemo(() => findConflicts(items), [items]);
  const itemFlags = useMemo(() => {
    const changed = asked?.changes.flatMap((change) => ("item" in change ? [change.item.id] : []));
    const pending: ItemFlagSource = {
      getFlags: () => new Map(changed?.map((id) => [id, ["pending"]])),
    };

    return { pending };
  }, [asked]);
  const [start] = useState(Date.now);

  const timeline = useTimeline({
    features,
    tracks,
    items,
    timeAdapter: adapter,
    clock,
    followPosition: 0.4,
    itemFlags,
    // One change at a time.
    readOnly: asked !== undefined,
    onContentChange: (update) => {
      setAsked(update);
      setMessage(`${update.label ?? "Change"}: asking the server…`);
      void askServer(update).then((refusal) => {
        if (refusal === undefined) {
          setItems(update.items.filter((item) => item.type !== "aggregate"));
        }
        setAsked(undefined);
        setMessage(refusal ?? `${update.label ?? "Change"}: accepted.`);
      });
    },
    initialState: {
      following: true,
      range: { start: start - 60 * MINUTE, end: start + 90 * MINUTE },
    },
    getTrackParent: (track) => (track.type === "recorder" ? track.data.siteId : undefined),
  });
  useEffect(
    () =>
      timeline.subscribeRefusals(({ diagnostics }) => {
        setMessage(`Refused: ${diagnostics[0]?.message ?? ""}`);
      }),
    [timeline],
  );
  const preview = useTimelineSelector(timeline, (current) => current.getEditPreview());
  const snapping = useTimelineSelector(timeline, (current) => current.isSnapping());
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
          <button
            type="button"
            aria-pressed={snapping}
            onClick={() => timeline.setSnapping(!snapping)}
          >
            Snap
          </button>
          {selected?.type === "reservation" && (
            <button type="button" onClick={() => timeline.removeItems([selected.id])}>
              Delete “{selected.data.title}”
            </button>
          )}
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
            {" · "}
            <span role="status">{preview?.diagnostics[0]?.message ?? message}</span>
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
      <footer>
        <p>
          Drag reservations to move them, their ends to resize them; Alt to not snap, Escape to give
          up. Shift + arrows move the one focused, Shift + Alt + ←→ its end. Recordings are only to
          be read.
        </p>
      </footer>
    </main>
  );
};
