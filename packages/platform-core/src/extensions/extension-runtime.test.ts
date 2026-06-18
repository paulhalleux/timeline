import { describe, expect, test } from "bun:test";

import {
  createExtensionPoint,
  createPlatform,
  createPlugin,
  DuplicateExtensionContributionError,
  PlatformStartupError,
  PluginSetupError,
  UnknownExtensionPointError,
} from "../index";

interface Exporter {
  readonly id: string;
  readonly title: string;
  readonly priority: number;
}

describe("extension runtime", () => {
  test("provides typed end-to-end contributions and reactive immutable snapshots", async () => {
    const exporters = createExtensionPoint<Exporter>({
      id: "subtitle.exporters",
      key: (exporter) => exporter.id,
      order: (exporter) => exporter.priority,
    });
    const subtitle = createPlugin({
      id: "subtitle",
      setup() {
        return { expose: { extensionPoints: { exporters } } };
      },
    });
    const formats = createPlugin({
      id: "formats",
      dependencies: [subtitle] as const,
      setup({ dependencies, extensions }) {
        const subtitleApi = dependencies.get(subtitle);
        extensions.contribute(subtitleApi.extensionPoints.exporters, {
          id: "vtt",
          title: "WebVTT",
          priority: 20,
        });
        extensions.contribute(subtitleApi.extensionPoints.exporters, {
          id: "srt",
          title: "SubRip",
          priority: 10,
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [formats, subtitle] });

    await platform.start();
    const selected = platform.extensions.select(exporters);
    const snapshots: (readonly Exporter[])[] = [];
    selected.subscribe((next) => snapshots.push(next));

    expect(platform.extensions.getAll(exporters).map((value) => value.id)).toEqual(["srt", "vtt"]);
    expect(Object.isFrozen(selected.get())).toBe(true);

    await platform.dispose();

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toEqual([]);
    expect(() => platform.extensions.getAll(exporters)).toThrow(UnknownExtensionPointError);
  });

  test("rejects duplicate keys without replacing the existing value", async () => {
    const point = createExtensionPoint<{ id: string; source: string }>({
      id: "duplicate.error",
      key: (value) => value.id,
      duplicates: "error",
    });
    const owner = createPlugin({
      id: "owner",
      setup() {
        return { expose: { point } };
      },
    });
    const contributor = createPlugin({
      id: "contributor",
      dependencies: [owner] as const,
      setup({ extensions }) {
        extensions.contribute(point, { id: "same", source: "first" });
        extensions.contribute(point, { id: "same", source: "second" });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [owner, contributor] });

    try {
      await platform.start();
      throw new Error("Expected startup to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(PlatformStartupError);
      const failure = (error as PlatformStartupError).failures.get("contributor");
      expect(failure?.phase).toBe("failed");
      const setupError =
        failure?.phase === "failed" && failure.error instanceof PluginSetupError
          ? failure.error
          : undefined;
      expect(setupError?.cause).toBeInstanceOf(DuplicateExtensionContributionError);
    }
  });

  test("supports replace fallback when the newer contribution is disposed", async () => {
    const point = createExtensionPoint<{ id: string; source: string }>({
      id: "duplicate.replace",
      key: (value) => value.id,
      duplicates: "replace",
    });
    const owner = createPlugin({
      id: "owner",
      setup() {
        return { expose: { point } };
      },
    });
    const first = createPlugin({
      id: "first",
      dependencies: [owner] as const,
      setup({ extensions }) {
        return {
          expose: {
            contribution: extensions.contribute(point, {
              id: "same",
              source: "first",
            }),
          },
        };
      },
    });
    const second = createPlugin({
      id: "second",
      dependencies: [owner] as const,
      setup({ extensions }) {
        return {
          expose: {
            contribution: extensions.contribute(point, {
              id: "same",
              source: "second",
            }),
          },
        };
      },
    });
    const platform = createPlatform({ plugins: [owner, first, second] });

    await platform.start();
    expect(platform.extensions.getAll(point)).toEqual([{ id: "same", source: "second" }]);

    platform.plugins.get(second).contribution.dispose();
    expect(platform.extensions.getAll(point)).toEqual([{ id: "same", source: "first" }]);

    await platform.dispose();
  });

  test("allows duplicate keys and preserves stable insertion order", async () => {
    const point = createExtensionPoint<{ id: string; source: string }>({
      id: "duplicate.allow",
      key: (value) => value.id,
      duplicates: "allow",
    });
    const owner = createPlugin({
      id: "owner",
      setup() {
        return { expose: { point } };
      },
    });
    const contributor = createPlugin({
      id: "contributor",
      dependencies: [owner] as const,
      setup({ extensions }) {
        extensions.contribute(point, { id: "same", source: "first" });
        extensions.contribute(point, { id: "same", source: "second" });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [contributor, owner] });

    await platform.start();

    expect(platform.extensions.getAll(point).map((value) => value.source)).toEqual([
      "first",
      "second",
    ]);
    await platform.dispose();
  });

  test("validates values before storing them", async () => {
    const point = createExtensionPoint<{ id: string }>({
      id: "validated",
      validate(value) {
        return { id: value.id.trim() };
      },
    });
    const owner = createPlugin({
      id: "owner",
      setup() {
        return { expose: { point } };
      },
    });
    const contributor = createPlugin({
      id: "contributor",
      dependencies: [owner] as const,
      setup({ extensions }) {
        extensions.contribute(point, { id: " normalized " });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [owner, contributor] });

    await platform.start();

    expect(platform.extensions.getAll(point)).toEqual([{ id: "normalized" }]);
    await platform.dispose();
  });

  test("rejects contributions to points that are not exposed by an active plugin", async () => {
    const unknown = createExtensionPoint<string>({ id: "unknown" });
    const contributor = createPlugin({
      id: "contributor",
      setup({ extensions }) {
        extensions.contribute(unknown, "value");
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [contributor] });

    try {
      await platform.start();
      throw new Error("Expected startup to fail");
    } catch (error) {
      const failure = (error as PlatformStartupError).failures.get("contributor");
      const setupError =
        failure?.phase === "failed" && failure.error instanceof PluginSetupError
          ? failure.error
          : undefined;
      expect(setupError?.cause).toBeInstanceOf(UnknownExtensionPointError);
    }
  });

  test("isolates contributions between platform instances", async () => {
    const point = createExtensionPoint<string>({ id: "isolated" });
    let sequence = 0;
    const plugin = createPlugin({
      id: "plugin",
      setup({ extensions }) {
        const value = `instance-${++sequence}`;
        return {
          expose: {
            point,
            contribute() {
              return extensions.contribute(point, value);
            },
          },
        };
      },
    });
    const first = createPlatform({ plugins: [plugin] });
    const second = createPlatform({ plugins: [plugin] });

    await Promise.all([first.start(), second.start()]);
    first.plugins.get(plugin).contribute();
    second.plugins.get(plugin).contribute();

    expect(first.extensions.getAll(point)).toEqual(["instance-1"]);
    expect(second.extensions.getAll(point)).toEqual(["instance-2"]);
    await Promise.all([first.dispose(), second.dispose()]);
  });
});
