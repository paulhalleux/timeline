import { defineTimelineFeature, type TimelineFeature } from "../../core/index.ts";

/** State {@link cursorFeature} keeps. */
export interface CursorState {
  /** Time the cursor is at; `null` for no cursor. */
  readonly cursor: number | null;
}

/** Members {@link cursorFeature} adds to a timeline. */
export interface CursorApi {
  /**
   * @returns Time the cursor is at; `null` for no cursor.
   */
  getCursor(): number | null;
  /**
   * Moves the cursor, to the nearest time the timeline's unit allows.
   *
   * @param time - Where to; `null` for no cursor.
   */
  setCursor(time: number | null): void;
}

/** A cursor: a time pointed at, such as the position of a player. No other model depends on it. */
export const cursorFeature: TimelineFeature<{
  readonly state: CursorState;
  readonly api: CursorApi;
}> = defineTimelineFeature({
  name: "cursor",
  state: {
    cursor: {
      initial: (): number | null => null,
      scope: "session",
      check: (time: number | null) =>
        time === null || Number.isFinite(time) ? undefined : "It must be finite, or null.",
    },
  },
  createTimeline: (timeline): CursorApi => ({
    getCursor: () => timeline.getFeatureState("cursor"),
    setCursor: (time) => {
      const adapter = timeline.getTimeAdapter();

      timeline.setState("cursor", time === null ? null : (adapter.quantize?.(time) ?? time));
    },
  }),
});
