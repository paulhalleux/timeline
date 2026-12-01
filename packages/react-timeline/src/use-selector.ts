import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";

import { createAtom } from "@tanstack/store";

/** What is kept between renders of what was selected. */
interface Cache<Selected> {
  readonly source: object;
  readonly selected: Selected;
}

/**
 * Reads a value computed from a timeline, through its members, and renders again when it changes.
 *
 * @typeParam Subject - The timeline.
 * @typeParam Selected - The value.
 * @param timeline - The timeline.
 * @param read - Computes the value. It may be written inline; with a stable identity, such as with
 * `useCallback`, the subscription is kept between renders.
 * @param compare - Tells whether two values are the same; `Object.is` by default.
 * @returns The value. It keeps its identity while `compare` finds it unchanged.
 * @remarks Everything `read` reads is tracked: the component renders again for nothing else.
 *
 * @example
 * ```tsx
 * const rows = useTimelineSelector(timeline, (current) => current.getViewRows());
 * ```
 */
export const useTimelineSelector = <Subject, Selected>(
  timeline: Subject,
  read: (timeline: Subject) => Selected,
  compare: (left: Selected, right: Selected) => boolean = Object.is,
): Selected => {
  const source = useMemo(
    () =>
      createAtom((): { readonly value: Selected } => ({ value: read(timeline) }), {
        compare: (left, right) => Object.is(left.value, right.value),
      }),
    [timeline, read],
  );
  const cache = useRef<Cache<Selected> | undefined>(undefined);

  const subscribe = useCallback(
    (onChange: () => void) => {
      const subscription = source.subscribe(() => onChange());

      return () => subscription.unsubscribe();
    },
    [source],
  );

  // React reads the snapshot several times per render: the same source gives the same result, and
  // an equal result keeps the previous one's identity.
  const getSelected = (): Selected => {
    const current = source.get();
    const cached = cache.current;
    if (cached !== undefined && cached.source === current) return cached.selected;

    const selected =
      cached !== undefined && compare(cached.selected, current.value)
        ? cached.selected
        : current.value;
    cache.current = { source: current, selected };

    return selected;
  };

  return useSyncExternalStore(subscribe, getSelected, getSelected);
};
