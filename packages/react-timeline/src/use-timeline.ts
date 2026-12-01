import { useEffect, useLayoutEffect, useState } from "react";

import {
  createTimeline,
  type Timeline,
  type TimelineCore,
  type TimelineCoreOptions,
  type TimelineFeatureMap,
  type TimelineOptions,
} from "@timeline/core";

/** Options of a timeline whose features are not known. */
type UntypedOptions = TimelineCoreOptions & { readonly features: TimelineFeatureMap };

/**
 * Creates a timeline, keeps its options up to date with every render, and activates it while the
 * component is mounted.
 *
 * @typeParam Features - Its features, by name.
 * @param options - Options of the timeline, as `createTimeline` takes them.
 * @returns The same timeline on every render.
 * @remarks The options of each render replace those of the one before: one left out takes its default
 * again. What a timeline is created with, its features, the definitions of its types, and the state it
 * starts with, is read on the first render. Records and callbacks may be given anew on every render:
 * nothing is computed again while they say the same.
 *
 * Creating a timeline starts nothing outside it, so one whose render React drops leaves nothing behind;
 * its features start their effects once the component is mounted, and stop them when it no longer is.
 *
 * @example
 * ```tsx
 * const timeline = useTimeline({ features: standardTimelineFeatures(), tracks, items });
 * ```
 */
export function useTimeline<const Features extends TimelineFeatureMap>(
  options: TimelineOptions<Features>,
): Timeline<Features>;

// The implementation does not need the types of the features: the signature above gives them.
export function useTimeline(options: UntypedOptions): TimelineCore {
  const [timeline] = useState(() => createTimeline(options));

  useLayoutEffect(() => {
    // Read once: a module of features evaluated again, as by hot reload, changes nothing until the
    // component is mounted again.
    const { features: _features, ...current } = options;
    timeline.setOptions(current);
  });

  useEffect(() => timeline.activate(), [timeline]);

  return timeline;
}
