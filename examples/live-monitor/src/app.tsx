import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  aggregationFeatures,
  elapsedMilliseconds,
  liveTimelineFeatures,
  playbackFeature,
  type PlaybackLimit,
  sizingFeature,
  standardTimelineFeatures,
  timelineFeatures,
  type TimelineOverlay,
} from "@timeline/core";
import {
  animationFrameDriver,
  createSystemClock,
  useTimeline,
  useTimelineSelector,
} from "@timeline/react";
import { TimelineView } from "@timeline/ui";

import { type Attempt as AttemptItem, keepUnchanged, poll, projectAt, tracks } from "./feed.ts";
import { Attempt, Density } from "./renderers.tsx";

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...aggregationFeatures(),
  ...liveTimelineFeatures(),
  sizing: sizingFeature,
  playback: playbackFeature,
});

/** How much faster than real the execution goes. */
const SPEED = 5;
/** How late the server observes. */
const LAG = 8_000;

const startedAt = Date.now() - 12_000;
const now = (): number => (Date.now() - startedAt) * SPEED;
const clock = createSystemClock({ interval: 100, now });
const adapter = elapsedMilliseconds();

const getSnapshot = () => poll(Math.max(0, now() - LAG));

/** Polls the server: the timeline knows nothing of it. */
const useSnapshot = () => {
  const [snapshot, setSnapshot] = useState(getSnapshot);

  useEffect(() => {
    const timer = setInterval(() => {
      setSnapshot((previous) => {
        const next = getSnapshot();

        return { ...next, attempts: keepUnchanged(previous.attempts, next.attempts) };
      });
    }, 1_000);

    return () => clearInterval(timer);
  }, []);

  return snapshot;
};

const RATES = [1, 5, 20];

export const App = (): ReactNode => {
  const snapshot = useSnapshot();
  const [cursor, setCursor] = useState<number | null>(null);
  const [replaying, setReplaying] = useState(false);

  const isReplay = replaying && cursor !== null;
  const items: readonly AttemptItem[] = useMemo(
    () => (isReplay ? projectAt(snapshot, cursor) : snapshot.attempts),
    [snapshot, isReplay, cursor],
  );
  // What is after the last observation is not known.
  const overlays = useMemo(
    (): readonly TimelineOverlay[] => [
      {
        id: "unknown",
        kind: "range",
        range: { start: snapshot.observedUntil, end: snapshot.observedUntil + 3_600_000 },
        layer: "foreground",
        role: "unknown",
      },
    ],
    [snapshot.observedUntil],
  );

  // Playing reaches what was observed last, waits there, and goes on as more is.
  const playbackLimits = useMemo(
    (): Readonly<Record<string, PlaybackLimit>> => ({
      observed: { limit: (time) => Math.min(Math.max(0, time), snapshot.observedUntil) },
    }),
    [snapshot.observedUntil],
  );

  const timeline = useTimeline({
    features,
    tracks,
    items,
    timeAdapter: adapter,
    clock,
    overlays,
    openEnd: isReplay ? cursor : snapshot.observedUntil,
    playbackDriver: animationFrameDriver,
    playbackLimits,
    rangeLimits: { min: -30_000 },
    state: { cursor },
    onCursorChange: setCursor,
    initialState: {
      following: true,
      range: { start: 0, end: 120_000 },
      expanded: { publish: false },
      playbackRate: SPEED,
    },
    defaultAggregation: { mode: "density", bins: 80 },
    defaultTrackLayout: { height: 34, overlap: { mode: "stack", laneHeight: 24, laneGap: 2 } },
    getTrackParent: (track) => track.data.parentId,
  });

  const following = useTimelineSelector(timeline, (current) => current.isFollowing());
  const playing = useTimelineSelector(timeline, (current) => current.isPlaying());
  const rate = useTimelineSelector(timeline, (current) => current.getFeatureState("playbackRate"));
  const running = snapshot.attempts.filter(({ data }) => data.status === "running").length;

  const replay = (): void => {
    if (replaying) {
      setReplaying(false);
      timeline.pause();
      timeline.setCursor(null);
      return;
    }

    setReplaying(true);
    timeline.batch(() => {
      timeline.stopFollowing();
      timeline.seek(timeline.getRange().start + 30_000);
      timeline.play();
    });
  };

  return (
    <main>
      <section>
        <header>
          <h2>Live monitor</h2>
          <button type="button" aria-pressed={following} onClick={() => timeline.goLive()}>
            {following ? "● Live" : "Go live"}
          </button>
          <button type="button" aria-pressed={replaying} onClick={replay}>
            {replaying ? "Stop replaying" : "Replay from here"}
          </button>
          <button type="button" disabled={!replaying} onClick={() => timeline.togglePlaying()}>
            {playing ? "Pause" : "Play"}
          </button>
          {RATES.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={each === rate}
              onClick={() => timeline.setPlaybackRate(each)}
            >
              {each}×
            </button>
          ))}
          <output>
            {running} running · {snapshot.attempts.length} attempts · observed until{" "}
            {adapter.format(Math.floor(snapshot.observedUntil / 1_000) * 1_000)}
            {cursor !== null &&
              ` · replaying ${adapter.format(Math.floor(cursor / 1_000) * 1_000)}`}
          </output>
        </header>
        <TimelineView
          timeline={timeline}
          label="Executions"
          getTrackLabel={({ data }) => data.label}
          getItemLabel={(item) =>
            item.type === "interval" ? (item.data.label ?? item.id) : "Summary"
          }
          itemRenderers={{ interval: Attempt, aggregate: Density }}
          onAxisPress={(time) => {
            timeline.seek(time);
            setReplaying(true);
          }}
        />
      </section>
      <footer>
        <p>
          Press the axis to replay from there: live data goes on meanwhile. Pan to stop following.
          Drag the bottom of a header, or Alt + ↑↓, to resize a track.
        </p>
      </footer>
    </main>
  );
};
