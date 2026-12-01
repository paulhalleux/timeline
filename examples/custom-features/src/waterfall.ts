import { defineTimelineFeature, layoutFeature, type LayoutStrategy } from "@timeline/core";

/** Height of a step without one given. */
const DEFAULT_STEP = 12;

/** A lane per item, in the order they start: none is used twice. */
const waterfallStrategy: LayoutStrategy = {
  arrange: ({ items, policy }) => {
    const given = policy.mode === "custom" ? policy.options?.["step"] : undefined;
    const step = typeof given === "number" ? given : DEFAULT_STEP;
    const ordered = items.toSorted((left, right) => left.start - right.start);

    return {
      height: ordered.length * step,
      placements: new Map(
        ordered.map(({ id }, lane) => [id, { top: lane * step, height: step, lane }]),
      ),
    };
  },
};

/** A way of laying out overlapping items: `{ mode: "custom", strategy: "waterfall" }`. */
export const waterfallFeature = defineTimelineFeature({
  name: "waterfall",
  dependencies: [layoutFeature],
  contributions: { layoutStrategies: { waterfall: waterfallStrategy } },
});
