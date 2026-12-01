import type { IntervalData, TimelineItem, TimelineTrack, TrackData } from "@timeline/core";

export type Track = TimelineTrack<"track", TrackData>;

/** Payload of an attempt. The application says what its status means; the timeline does not read it. */
export interface AttemptData extends IntervalData {
  readonly label: string;
  readonly status: "running" | "succeeded" | "failed";
}

export type Attempt = TimelineItem<"interval", AttemptData>;

/** What the server told last. */
export interface Snapshot {
  readonly attempts: readonly Attempt[];
  /** How far executions were observed. Nothing is known after it. */
  readonly observedUntil: number;
}

const SERVICES: Readonly<Record<string, readonly string[]>> = {
  ingest: ["decode", "validate", "store"],
  render: ["frames", "audio", "mux"],
  publish: ["upload", "notify"],
};

export const tracks: readonly Track[] = Object.entries(SERVICES).flatMap(([service, steps]) => [
  { id: service, type: "track", data: { label: service } },
  ...steps.map((step): Track => ({
    id: `${service}.${step}`,
    type: "track",
    data: { label: step, parentId: service },
  })),
]);

const SECOND = 1_000;
const steps = tracks.filter(({ data }) => data.parentId !== undefined);

/**
 * What the server will have run at some time: always the same, as a fixture.
 *
 * @param until - The time.
 * @returns Every attempt started by then, as it will end.
 */
const getPlan = (
  until: number,
): readonly { readonly attempt: Attempt; readonly end: number; readonly failed: boolean }[] =>
  steps.flatMap((track, row) => {
    const plan: { attempt: Attempt; end: number; failed: boolean }[] = [];

    for (let index = 0, start = row * 4 * SECOND; start < until; index += 1) {
      const length = (6 + ((row * 7 + index * 5) % 13)) * SECOND;
      plan.push({
        attempt: {
          id: `${track.id}#${index + 1}`,
          type: "interval",
          trackId: track.id,
          data: { label: `Run ${index + 1}`, status: "running", start },
        },
        end: start + length,
        failed: (row + index) % 6 === 5,
      });
      start += ((row + index) % 4 === 0 ? 0.7 : 1.4) * length;
    }

    return plan;
  });

/**
 * Asks the server.
 *
 * @param observedUntil - What it observed until.
 * @returns What it knows.
 */
export const poll = (observedUntil: number): Snapshot => ({
  observedUntil,
  attempts: getPlan(observedUntil).map(({ attempt, end, failed }) =>
    end > observedUntil
      ? attempt
      : { ...attempt, data: { ...attempt.data, end, status: failed ? "failed" : "succeeded" } },
  ),
});

/**
 * Shows what was known at some time. What happened then is the application's to say: a timeline plays a
 * cursor, and reconstructs nothing.
 *
 * @param snapshot - What the server told.
 * @param time - The time.
 * @returns The attempts started by then, those that ended later still running.
 */
export const projectAt = ({ attempts }: Snapshot, time: number): readonly Attempt[] =>
  attempts
    .filter(({ data }) => data.start <= time)
    .map((attempt) => {
      const { end: _end, ...data } = attempt.data;

      return attempt.data.end === undefined || attempt.data.end <= time
        ? attempt
        : { ...attempt, data: { ...data, status: "running" } };
    });

/**
 * Keeps attempts that did not change, so that nothing is computed again for them.
 *
 * @param previous - Attempts as they were.
 * @param next - Attempts as they are told.
 * @returns The attempts, unchanged ones being those from before.
 */
export const keepUnchanged = (
  previous: readonly Attempt[],
  next: readonly Attempt[],
): readonly Attempt[] => {
  const before = new Map(previous.map((attempt) => [attempt.id, attempt]));

  return next.map((attempt) => {
    const known = before.get(attempt.id);

    return known?.data.status === attempt.data.status && known.data.end === attempt.data.end
      ? known
      : attempt;
  });
};
