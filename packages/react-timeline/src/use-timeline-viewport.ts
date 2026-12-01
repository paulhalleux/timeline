import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

import { anchorScroll, type LayoutModel, type ViewportSize } from "@timeline/core";

import { useTimelineSelector } from "./use-selector.ts";
import {
  attachViewportGestures,
  type GestureOptions,
  type GestureTimeline,
} from "./viewport-gestures.ts";

/** A timeline whose rows an element scrolls: one with the viewport and layout features. */
export interface ScrolledTimeline extends GestureTimeline {
  getFeatureState(key: "scrollTop"): number;
  getLayoutModel(): LayoutModel;
  setViewportSize(size: ViewportSize): void;
  setScrollTop(scrollTop: number): void;
}

const readScrollTop = (timeline: ScrolledTimeline): number => timeline.getFeatureState("scrollTop");
const readLayout = (timeline: ScrolledTimeline): LayoutModel => timeline.getLayoutModel();

/**
 * Makes an element the viewport of a timeline: its size and its scrolling are the timeline's, and the
 * wheel, pointers and touches pan and zoom.
 *
 * @param timeline - The timeline.
 * @param ref - The element scrolling rows, as tall as `getLayoutModel().height` inside, below what is
 * above them.
 * @param options - What is before and above the plot, and what a press does.
 * @remarks Rows shown stay in place while those above them change.
 */
export const useTimelineViewport = (
  timeline: ScrolledTimeline,
  ref: RefObject<HTMLElement | null>,
  options: GestureOptions,
): void => {
  const { insetLeft, insetTop } = options;
  const optionsRef = useRef(options);
  useLayoutEffect(() => {
    optionsRef.current = options;
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;

    const measure = (): void => {
      timeline.setViewportSize({
        width: Math.max(0, element.clientWidth - insetLeft),
        height: Math.max(0, element.clientHeight - insetTop),
      });
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);

    return () => observer.disconnect();
  }, [timeline, ref, insetLeft, insetTop]);

  useEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;

    const onScroll = (): void => timeline.setScrollTop(element.scrollTop);
    element.addEventListener("scroll", onScroll, { passive: true });
    const detach = attachViewportGestures(element, timeline, () => optionsRef.current);

    return () => {
      element.removeEventListener("scroll", onScroll);
      detach();
    };
  }, [timeline, ref]);

  // Rows shown stay in place while those above them change.
  const layout = useTimelineSelector(timeline, readLayout);
  const layoutRef = useRef(layout);
  useLayoutEffect(() => {
    const previous = layoutRef.current;
    layoutRef.current = layout;
    if (previous === layout) return;

    timeline.setScrollTop(anchorScroll(previous, layout, timeline.getFeatureState("scrollTop")));
  }, [timeline, layout]);

  const scrollTop = useTimelineSelector(timeline, readScrollTop);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;

    // The element scrolls no further than its content.
    const furthest = Math.max(0, Math.ceil(layout.height + insetTop - element.clientHeight));
    const target = Math.min(scrollTop, furthest);
    if (Math.abs(element.scrollTop - target) >= 1) element.scrollTop = target;
    if (target !== scrollTop) timeline.setScrollTop(target);
  }, [timeline, ref, scrollTop, layout, insetTop]);
};
