import { describe, expect, test } from "bun:test";

import {
  createPlatform,
  createPlugin,
  DuplicatePluginIdError,
  PlatformStartupError,
  PluginNotActiveError,
  PluginSetupError,
} from "../index";

describe("plugin runtime", () => {
  test("infers public APIs and restricts setup to declared dependencies", async () => {
    const base = createPlugin({
      id: "base",
      setup() {
        return { expose: { value: 41 } };
      },
    });
    const feature = createPlugin({
      id: "feature",
      dependencies: [base] as const,
      setup({ dependencies }) {
        const baseApi = dependencies.get(base);
        return { expose: { value: baseApi.value + 1 } };
      },
    });
    const platform = createPlatform({ plugins: [feature, base] });

    await platform.start();

    expect(platform.plugins.get(feature).value).toBe(42);
    await platform.dispose();
  });

  test("creates separate runtime APIs for independent platform instances", async () => {
    let sequence = 0;
    const plugin = createPlugin({
      id: "instance",
      setup() {
        return { expose: { sequence: ++sequence } };
      },
    });
    const first = createPlatform({ plugins: [plugin] });
    const second = createPlatform({ plugins: [plugin] });

    await Promise.all([first.start(), second.start()]);

    expect(first.plugins.get(plugin)).not.toBe(second.plugins.get(plugin));
    expect(first.plugins.get(plugin).sequence).toBe(1);
    expect(second.plugins.get(plugin).sequence).toBe(2);
    await Promise.all([first.dispose(), second.dispose()]);
  });

  test("activates dependencies first and disposes in reverse order", async () => {
    const events: string[] = [];
    const base = createPlugin({
      id: "base",
      setup() {
        events.push("base:setup");
        return {
          expose: { value: 1 },
          dispose() {
            events.push("base:dispose");
          },
        };
      },
    });
    const feature = createPlugin({
      id: "feature",
      dependencies: [base] as const,
      async setup({ dependencies, owner }) {
        events.push("feature:setup");
        owner.add(() => {
          events.push("feature:owner");
        });
        await Promise.resolve();
        return {
          expose: { value: dependencies.get(base).value + 1 },
          dispose() {
            events.push("feature:dispose");
          },
        };
      },
    });
    const platform = createPlatform({ plugins: [feature, base] });

    await platform.start();
    await platform.dispose();

    expect(events).toEqual([
      "base:setup",
      "feature:setup",
      "feature:dispose",
      "feature:owner",
      "base:dispose",
    ]);
    expect(() => platform.plugins.get(feature)).toThrow(PluginNotActiveError);
  });

  test("validates the complete graph before any setup runs", async () => {
    let setups = 0;
    const first = createPlugin({
      id: "same",
      setup() {
        setups += 1;
        return { expose: {} };
      },
    });
    const second = createPlugin({
      id: "same",
      setup() {
        setups += 1;
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [first, second] });

    await expect(platform.start()).rejects.toBeInstanceOf(DuplicatePluginIdError);
    expect(setups).toBe(0);
    expect(platform.status.get().phase).toBe("failed");
  });

  test("rolls back partial setup and blocks dependents", async () => {
    const events: string[] = [];
    const broken = createPlugin({
      id: "broken",
      setup({ owner }) {
        owner.add(() => {
          events.push("broken:cleanup");
        });
        throw new Error("boom");
      },
    });
    const dependent = createPlugin({
      id: "dependent",
      dependencies: [broken] as const,
      setup() {
        events.push("dependent:setup");
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [dependent, broken] });

    try {
      await platform.start();
      throw new Error("Expected startup to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(PlatformStartupError);
      const startupError = error as PlatformStartupError;
      expect(startupError.failures.get("broken")?.phase).toBe("failed");
      expect(startupError.failures.get("dependent")).toMatchObject({
        phase: "blocked",
        dependencyId: "broken",
      });
      const brokenStatus = startupError.failures.get("broken");
      expect(brokenStatus?.phase === "failed" && brokenStatus.error).toBeInstanceOf(
        PluginSetupError,
      );
    }

    expect(events).toEqual(["broken:cleanup"]);
    expect(platform.plugins.getStatus(broken)?.phase).toBe("failed");
    expect(platform.plugins.getStatus(dependent)?.phase).toBe("blocked");
  });

  test("aborts in-progress setup and waits before disposal", async () => {
    let setupStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      setupStarted = resolve;
    });
    const plugin = createPlugin({
      id: "abortable",
      async setup({ signal }) {
        setupStarted();
        await new Promise<void>((resolve) => {
          signal.addEventListener("abort", () => resolve(), { once: true });
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    const start = platform.start();
    await started;
    const dispose = platform.dispose();

    await expect(start).resolves.toBeUndefined();
    await expect(dispose).resolves.toBeUndefined();
    expect(platform.status.get()).toEqual({ phase: "disposed" });
  });

  test("continues disposal and aggregates plugin failures", async () => {
    const events: string[] = [];
    const first = createPlugin({
      id: "first",
      setup() {
        return {
          expose: {},
          dispose() {
            events.push("first");
            throw new Error("first failed");
          },
        };
      },
    });
    const second = createPlugin({
      id: "second",
      setup() {
        return {
          expose: {},
          dispose() {
            events.push("second");
            throw new Error("second failed");
          },
        };
      },
    });
    const platform = createPlatform({ plugins: [first, second] });

    await platform.start();
    await expect(platform.dispose()).rejects.toBeInstanceOf(AggregateError);

    expect(events).toEqual(["second", "first"]);
    expect(platform.status.get()).toEqual({ phase: "disposed" });
  });
});
