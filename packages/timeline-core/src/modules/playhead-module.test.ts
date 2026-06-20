import { describe, expect, test } from "bun:test";

import { PlayheadModule } from "./playhead-module";

describe("PlayheadModule", () => {
  test("updates viewport-following behavior at runtime", () => {
    const playhead = new PlayheadModule();

    expect(playhead.getFollowPlayhead()).toBe(false);
    playhead.setFollowPlayhead(true);
    expect(playhead.getFollowPlayhead()).toBe(true);
  });
});
