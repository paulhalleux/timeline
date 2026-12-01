import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  commandFeatures,
  createTimeline,
  standardTimelineFeatures,
  timelineFeatures,
} from "@timeline/core";

import { useTimelineShortcuts } from "../src/index.ts";

const setUp = () => {
  const run = vi.fn<() => void>();
  const timeline = createTimeline({
    features: timelineFeatures({ ...standardTimelineFeatures(), ...commandFeatures() }),
    tracks: [],
    items: [],
    commands: [
      { id: "run", label: "Run", keys: ["R"], execute: run },
      { id: "play", label: "Play", keys: ["Space"], execute: run },
    ],
  });
  const Page = ({ enabled }: { readonly enabled: boolean }) => {
    useTimelineShortcuts(timeline, enabled);

    return (
      <>
        <input aria-label="Name" />
        <button type="button">Press</button>
        <div data-testid="keeps" onKeyDown={(event) => event.preventDefault()} role="application" />
      </>
    );
  };

  return { run, Page };
};

describe("useTimelineShortcuts", () => {
  it("runs commands by their keys, but where keys are for something else", () => {
    const { run, Page } = setUp();
    const { getByLabelText, getByText, getByTestId, rerender, unmount } = render(
      <Page enabled={true} />,
    );

    // `fireEvent` tells whether the key was left to the browser.
    expect(fireEvent.keyDown(document.body, { key: "r" })).toBe(false);
    expect(fireEvent.keyDown(document.body, { key: "x" })).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(getByLabelText("Name"), { key: "r" });
    fireEvent.keyDown(getByText("Press"), { key: " " });
    fireEvent.keyDown(getByTestId("keeps"), { key: "r" });
    expect(run).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(getByText("Press"), { key: "r" });
    expect(run).toHaveBeenCalledTimes(2);

    rerender(<Page enabled={false} />);
    fireEvent.keyDown(document.body, { key: "r" });
    rerender(<Page enabled={true} />);
    unmount();
    fireEvent.keyDown(document.body, { key: "r" });
    expect(run).toHaveBeenCalledTimes(2);
  });
});
