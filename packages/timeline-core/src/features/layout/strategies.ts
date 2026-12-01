import type { Diagnostic } from "../../core/index.ts";
import { assignLanes, compareIntervals, expandLanes, type LaneInterval } from "./lanes.ts";
import {
  LAYOUT_CODES,
  type LanePlacement,
  type LayoutStrategy,
  type OverlapPolicy,
} from "./types.ts";

/** The policy of a mode. */
type PolicyOf<Mode extends OverlapPolicy["mode"]> = Extract<OverlapPolicy, { readonly mode: Mode }>;

/**
 * @param gap - Space between lanes, if any.
 * @returns The space, never negative.
 */
const readGap = (gap: number | undefined): number => Math.max(0, gap ?? 0);

/**
 * Divides a height into lanes.
 *
 * @param height - The height.
 * @param count - How many lanes.
 * @param gap - Space between them: none when it leaves no place for lanes.
 * @returns Height of each, the space between them, and whether that space was dropped. Heights and
 * spaces add up to the height: nothing is rounded.
 */
const divideLanes = (
  height: number,
  count: number,
  gap: number,
): { readonly laneHeight: number; readonly gap: number; readonly dropped: boolean } => {
  const laneHeight = (height - (count - 1) * gap) / count;
  if (laneHeight > 0 || gap === 0) {
    return { laneHeight: Math.max(0, laneHeight), gap, dropped: false };
  }

  return { laneHeight: height / count, gap: 0, dropped: true };
};

/** Every item fills the track. */
export const overlayStrategy: LayoutStrategy<PolicyOf<"overlay">> = {
  arrange: ({ items, height }) => ({
    height,
    placements: new Map(items.map(({ id }) => [id, { top: 0, height, lane: 0 }])),
  }),
};

/** Lanes of a fixed height, which the track grows to hold. */
export const stackStrategy: LayoutStrategy<PolicyOf<"stack">> = {
  arrange: ({ items, height, policy }) => {
    const gap = readGap(policy.laneGap);
    const laneHeight = Math.max(0, policy.laneHeight ?? height);
    const { lanes, laneCount } = assignLanes(items);

    return {
      height: Math.max(height, laneCount * laneHeight + Math.max(0, laneCount - 1) * gap),
      placements: new Map(
        [...lanes].map(([id, lane]) => [
          id,
          { top: lane * (laneHeight + gap), height: laneHeight, lane },
        ]),
      ),
    };
  },
};

/** Lanes dividing the height of the track. */
export const shareStrategy: LayoutStrategy<PolicyOf<"share">> = {
  arrange: ({ items, height: asked, policy, track }) => {
    const gap = readGap(policy.laneGap);
    const assignment = assignLanes(items);
    const least = (policy.overflow ?? "grow") === "grow" ? (policy.minLaneHeight ?? 0) : 0;
    const needed = assignment.laneCount * least + Math.max(0, assignment.laneCount - 1) * gap;
    const height = least > 0 ? Math.max(asked, needed) : asked;
    let dropped = false;

    const getLaneCount = (id: string): number =>
      policy.allocation === "component"
        ? (assignment.componentLanes[assignment.components.get(id) ?? 0] ?? 1)
        : assignment.laneCount;
    const spans =
      policy.expandIntoFreeLanes === true
        ? expandLanes(items, assignment, getLaneCount)
        : undefined;

    const placements = new Map<string, LanePlacement>();
    for (const [id, lane] of assignment.lanes) {
      const divided = divideLanes(height, getLaneCount(id), gap);
      const span = spans?.get(id) ?? 1;
      const pitch = divided.laneHeight + divided.gap;
      dropped ||= divided.dropped;

      placements.set(id, {
        top: lane * pitch,
        height: span * pitch - divided.gap,
        lane,
        ...(span === 1 ? {} : { laneSpan: span }),
      });
    }

    const diagnostics: readonly Diagnostic[] = dropped
      ? [
          {
            code: LAYOUT_CODES.GAPS_DROPPED,
            message: `Track "${track.id}" is too low for the gaps between its lanes.`,
            severity: "warning",
            track: track.id,
          },
        ]
      : [];

    return { height, placements, diagnostics };
  },
};

/** Items lower and lower, over each other. */
export const cascadeStrategy: LayoutStrategy<PolicyOf<"cascade">> = {
  arrange: ({ items, height: asked, policy }) => {
    const offset = Math.max(0, policy.offset);
    const least = Math.max(0, policy.minItemHeight ?? 0);
    const { lanes, components, componentLanes, laneCount } = assignLanes(items);
    const height = Math.max(asked, Math.max(0, laneCount - 1) * offset + least);

    return {
      height,
      placements: new Map(
        [...lanes].map(([id, lane]) => {
          const steps = (componentLanes[components.get(id) ?? 0] ?? 1) - 1;
          const itemHeight = Math.max(least, height - steps * offset);
          // An offset the track has no place for is shortened rather than left out.
          const top = Math.min(lane * offset, height - itemHeight);

          return [id, { top, height: itemHeight, lane }];
        }),
      ),
    };
  },
};

/**
 * @param items - Intervals of one lane.
 * @returns Those starting before another one ends.
 */
const findCollisions = (items: readonly LaneInterval[]): readonly LaneInterval[] => {
  let end = -Infinity;

  return items.toSorted(compareIntervals).filter((item) => {
    const collides = item.start < end;
    end = Math.max(end, item.end);

    return collides;
  });
};

/** Lanes the application says. */
export const fixedStrategy: LayoutStrategy<PolicyOf<"fixed">> = {
  arrange: ({ items, height, policy }) => {
    const count = Math.max(1, Math.floor(policy.laneCount));
    const { laneHeight, gap } = divideLanes(height, count, readGap(policy.laneGap));
    const diagnostics: Diagnostic[] = [];
    const byLane = new Map<number, LaneInterval[]>();
    const placements = new Map<string, LanePlacement>();

    for (const item of items) {
      const isValid =
        item.lane !== undefined &&
        Number.isInteger(item.lane) &&
        item.lane >= 0 &&
        item.lane < count;
      const lane = isValid ? (item.lane ?? 0) : 0;
      if (!isValid) {
        diagnostics.push({
          code: LAYOUT_CODES.INVALID_LANE,
          message: `Item "${item.id}" is in no lane from 0 to ${count - 1}.`,
          severity: "warning",
          item: item.id,
        });
      }

      byLane.set(lane, [...(byLane.get(lane) ?? []), item]);
      placements.set(item.id, { top: lane * (laneHeight + gap), height: laneHeight, lane });
    }

    if (policy.collision === "diagnostic") {
      for (const { id } of [...byLane.values()].flatMap(findCollisions)) {
        diagnostics.push({
          code: LAYOUT_CODES.LANE_COLLISION,
          message: `Item "${id}" overlaps another one of its lane.`,
          severity: "warning",
          item: id,
        });
      }
    }

    return { height, placements, diagnostics };
  },
};
