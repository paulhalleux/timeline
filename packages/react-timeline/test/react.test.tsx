import { act } from "react";

import { render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  createTimeline,
  defineTimelineFeature,
  standardTimelineFeatures,
  timelineFeatures,
} from "@timeline/core";

import { createTimelineContext, useTimeline, useTimelineSelector } from "../src/index.ts";

const interval = (id: string, start: number, end: number) =>
  ({ id, type: "interval", trackId: "t", data: { start, end } }) as const;
const tracks = [{ id: "t", type: "track", data: { label: "T" } }] as const;

const create = () =>
  createTimeline({
    features: standardTimelineFeatures(),
    tracks,
    items: [interval("x", 0, 10)],
  });

const createEffects = () => {
  const calls: string[] = [];
  const effects = defineTimelineFeature({
    name: "effects",
    createTimeline: (_, { onActivate }) => {
      onActivate(() => {
        calls.push("start");

        return () => calls.push("stop");
      });

      return {};
    },
  });

  return { calls, features: timelineFeatures({ ...standardTimelineFeatures(), effects }) };
};

describe("useTimeline", () => {
  it("keeps one timeline, whose options follow renders", () => {
    const { result, rerender } = renderHook(
      ({ end }) =>
        useTimeline({
          features: standardTimelineFeatures(),
          tracks,
          items: [interval("x", 0, end)],
          getTrackLayout: (track) => ({ height: track.id.length * 20 }),
        }),
      { initialProps: { end: 10 } },
    );
    const timeline = result.current;
    timeline.selectItem("x");
    timeline.zoomTo({ start: 2, end: 3 });
    rerender({ end: 50 });

    expect(result.current).toBe(timeline);
    expect(timeline.getResolvedExtent("x")?.end).toBe(50);
    expect(timeline.isItemSelected("x")).toBe(true);
    expect(timeline.getRange()).toEqual({ start: 2, end: 3 });
  });

  it("starts effects when mounted, and stops them when unmounted", () => {
    const { calls, features } = createEffects();
    const { unmount } = renderHook(() => useTimeline({ features, tracks, items: [] }));
    expect(calls).toEqual(["start"]);

    unmount();
    expect(calls).toEqual(["start", "stop"]);
  });

  it("leaves nothing started under strict mode", () => {
    const { calls, features } = createEffects();
    const { unmount } = renderHook(() => useTimeline({ features, tracks, items: [] }), {
      reactStrictMode: true,
    });
    expect(calls).toEqual(["start", "stop", "start"]);

    unmount();
    expect(calls).toEqual(["start", "stop", "start", "stop"]);
  });

  it("takes state the application owns from each render", () => {
    const onCursorChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ cursor }) =>
        useTimeline({
          features: standardTimelineFeatures(),
          tracks,
          items: [],
          state: { cursor },
          onCursorChange,
        }),
      { initialProps: { cursor: 1 } },
    );
    act(() => result.current.setCursor(8));
    expect(result.current.getCursor()).toBe(1);
    expect(onCursorChange).toHaveBeenCalledExactlyOnceWith(8);

    rerender({ cursor: 8 });
    expect(result.current.getCursor()).toBe(8);
  });

  it("keeps the features of the first render, such as while hot reloading", () => {
    const { features } = createEffects();
    const { features: reloaded } = createEffects();
    const { result, rerender } = renderHook(
      (props) => useTimeline({ ...props, tracks, items: [] }),
      { initialProps: { features } },
    );
    const timeline = result.current;
    rerender({ features: reloaded });

    expect(result.current).toBe(timeline);
    expect(timeline.hasFeature(features.effects)).toBe(true);
  });

  it("settles when records and callbacks are given anew on every render", () => {
    let renders = 0;
    const Schedule = () => {
      renders += 1;
      const timeline = useTimeline({
        features: standardTimelineFeatures(),
        tracks: [{ id: "t", type: "track", data: { label: "T" } }],
        items: [interval("x", 0, 10)].map((item) => ({ ...item, data: { ...item.data } })),
        getTrackParent: (track) => track.data.parentId,
        getTrackLayout: (track) => ({ height: track.id.length * 20 }),
      });
      const rows = useTimelineSelector(timeline, (current) => current.getLayoutModel().rows);
      const selection = useTimelineSelector(timeline, (current) => current.getSelection());

      return <p>{rows.length + selection.items.length}</p>;
    };
    render(<Schedule />);

    expect(renders).toBeLessThan(5);
  });
});

describe("useTimelineSelector", () => {
  it("renders again only when the value read changes", () => {
    const timeline = create();
    const { result } = renderHook(() => {
      const renders = vi.fn();
      renders();

      return useTimelineSelector(timeline, (current) => current.isItemSelected("x"));
    });
    let renders = 0;
    const Counted = () => {
      renders += 1;

      return <p>{String(useTimelineSelector(timeline, (current) => current.getRange().start))}</p>;
    };
    render(<Counted />);
    act(() => timeline.setCursor(4));
    act(() => timeline.selectItem("x"));
    expect(result.current).toBe(true);
    expect(renders).toBe(1);

    act(() => timeline.panBy(1));
    expect(renders).toBe(2);
  });

  it("reads values made anew each time, when they compare equal", () => {
    const timeline = create();
    const { result } = renderHook(() =>
      useTimelineSelector(
        timeline,
        (current) => ({ count: current.getItems().length }),
        (left, right) => left.count === right.count,
      ),
    );
    const before = result.current;
    act(() => timeline.setCursor(4));
    expect(result.current).toBe(before);

    act(() => timeline.setOptions((options) => ({ ...options, items: [] })));
    expect(result.current).toEqual({ count: 0 });
  });
});

describe("createTimelineContext", () => {
  it("gives the timeline, which it does not dispose of", () => {
    const timeline = create();
    const { TimelineProvider, useTimelineContext } = createTimelineContext<typeof timeline>();
    const Label = () => <p>{useTimelineContext().getItems().length}</p>;
    const { container, unmount } = render(
      <TimelineProvider timeline={timeline}>
        <Label />
      </TimelineProvider>,
    );
    expect(container.textContent).toBe("1");

    unmount();
    expect(timeline.isDisposed()).toBe(false);
  });

  it("refuses to be read outside its provider", () => {
    const { useTimelineContext } = createTimelineContext();
    vi.spyOn(console, "error").mockReturnValue(undefined);

    expect(() => renderHook(() => useTimelineContext())).toThrow("inside its TimelineProvider");
  });
});
