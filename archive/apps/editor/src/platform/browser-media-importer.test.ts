import { describe, expect, test } from "bun:test";

import { browserMediaImporter } from "./browser-media-importer";

describe("browserMediaImporter", () => {
  test("rejects empty media before attempting browser decoding", async () => {
    await expect(
      browserMediaImporter.import({
        name: "empty.mp4",
        type: "video/mp4",
        data: new ArrayBuffer(0),
      }),
    ).rejects.toThrow('"empty.mp4" is empty and contains no media data');
  });
});
