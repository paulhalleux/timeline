/** Measures the engine on synthetic records. Run `pnpm build` first: it measures what is published. */
import {
  createTimeline,
  editableTimelineFeatures,
  genericEditingFeature,
  standardTimelineFeatures,
  timelineFeatures,
} from "@timeline/core";

const features = timelineFeatures({
  ...standardTimelineFeatures(),
  ...editableTimelineFeatures(),
  genericEditing: genericEditingFeature,
});

const TRACKS = 200;
const ROUNDS = 15;

/**
 * @param count - How many items.
 * @param duration - How long they are at most: the longer, the more they overlap.
 * @returns Records, always the same.
 */
const createRecords = (count: number, duration: number) => {
  let seed = 5;
  const random = (): number => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  return {
    tracks: Array.from(
      { length: TRACKS },
      (_, index) =>
        ({
          id: `t${index}`,
          type: "track",
          data: {
            label: `T${index}`,
            parentId: index % 10 === 0 ? undefined : `t${index - (index % 10)}`,
          },
        }) as const,
    ),
    items: Array.from({ length: count }, (_, index) => {
      const start = random() * 10_000;
      const end = index % 500 === 0 ? undefined : start + random() * duration;

      return {
        id: `i${index}`,
        type: "interval",
        trackId: `t${index % TRACKS}`,
        data: { start, end },
      } as const;
    }),
  };
};

/**
 * @param run - What to measure.
 * @returns Its median time, in milliseconds.
 */
const measure = (run: (round: number) => void): number => {
  const times = Array.from({ length: ROUNDS }, (_, round) => {
    const start = performance.now();
    run(round);

    return performance.now() - start;
  });

  return times.toSorted((left, right) => left - right)[ROUNDS >> 1] ?? 0;
};

const rows = [100, 1_000, 10_000, 100_000].flatMap((count) =>
  (["sparse", "dense"] as const).map((density) => {
    // About as many items at once on a track as there are, divided by 10, when dense.
    const duration = density === "sparse" ? (10_000 / (count / TRACKS)) * 0.4 : 2_000;
    const records = createRecords(count, duration);
    const create = () =>
      createTimeline({
        features,
        ...records,
        openEnd: 10_000,
        getTrackParent: (track) => track.data.parentId,
        initialState: {
          range: { start: 4_000, end: 5_000 },
          viewportSize: { width: 1_400, height: 800 },
        },
      });
    const draw = (timeline: ReturnType<typeof create>): void => {
      for (const { track } of timeline.getViewRows()) timeline.getViewItems(track.id);
      timeline.getViewOverlays();
    };

    const first = measure(() => draw(create()));
    const timeline = create();
    draw(timeline);

    const edited = createTimeline({
      features,
      ...records,
      contentOwner: "timeline",
      openEnd: 10_000,
      getTrackParent: (track) => track.data.parentId,
      initialState: {
        range: { start: 4_000, end: 5_000 },
        viewportSize: { width: 1_400, height: 800 },
      },
    });
    draw(edited);
    const gesture = edited.beginMove(["i1", "i2", "i3"]);
    const drag = measure((round) => {
      gesture.update({ delta: round * 3, trackId: `t${(round % 5) + 1}` });
      draw(edited);
    });
    gesture.cancel();

    return {
      items: count,
      density,
      "create, draw": first,
      pan: measure(() => {
        timeline.panBy(3);
        draw(timeline);
      }),
      zoom: measure((round) => {
        timeline.zoomBy(round % 2 === 0 ? 0.9 : 1 / 0.9);
        draw(timeline);
      }),
      cursor: measure((round) => {
        timeline.setCursor(4_000 + round);
        draw(timeline);
      }),
      "refresh one": measure((round) => {
        timeline.setOptions((options) => ({
          ...options,
          items: options.items.with(1, {
            id: "i1",
            type: "interval",
            trackId: "t1",
            data: { start: round, end: round + 10 },
          } as const),
        }));
        draw(timeline);
      }),
      "open end": measure((round) => {
        timeline.setOptions((options) => ({ ...options, openEnd: 10_000 + round }));
        draw(timeline);
      }),
      drag,
      edit: measure((round) => {
        edited.moveItem("i1", { start: round * 5 });
        draw(edited);
      }),
      collapse: measure((round) => {
        timeline.toggleTrackExpanded(`t${(round % 10) * 10}`);
        draw(timeline);
      }),
    };
  }),
);

console.table(
  rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === "number" && key !== "items" ? Number(value.toFixed(2)) : value,
      ]),
    ),
  ),
);
