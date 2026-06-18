import { describe, expect, test } from "bun:test";
import { createStore } from "@ptl/store";

import {
  and,
  createContextKey,
  createPlatform,
  createPlugin,
  DuplicateContextKeyIdError,
  equals,
  falsy,
  not,
  notEquals,
  or,
  PlatformStartupError,
  PluginSetupError,
  truthy,
} from "../index";

describe("context runtime", () => {
  test("provides typed defaults, writes, resets, and reactive selection", async () => {
    const focused = createContextKey({
      id: "editor.focused",
      defaultValue: false,
    });
    const mode = createContextKey<"subtitle" | "audio">({
      id: "editor.mode",
      defaultValue: "audio",
    });
    const plugin = createPlugin({
      id: "context-owner",
      setup() {
        return { expose: { focused, mode } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    expect(platform.context.get(focused)).toBe(false);
    await platform.start();
    const values: boolean[] = [];
    platform.context.select(focused).subscribe((next) => values.push(next));

    platform.context.set(focused, true);
    platform.context.set(mode, "subtitle");
    expect(platform.context.get(focused)).toBe(true);
    expect(platform.context.get(mode)).toBe("subtitle");

    platform.context.reset(focused);
    expect(platform.context.get(focused)).toBe(false);
    expect(values).toEqual([true, false]);
    await platform.dispose();
  });

  test("evaluates boolean, comparison, and nested structural expressions", async () => {
    const focused = createContextKey({
      id: "focused",
      defaultValue: false,
    });
    const selectedId = createContextKey<string | undefined>({
      id: "selected",
      defaultValue: undefined,
    });
    const mode = createContextKey<"subtitle" | "audio">({
      id: "mode",
      defaultValue: "audio",
    });
    const expression = and(
      focused,
      notEquals(selectedId, undefined),
      or(equals(mode, "subtitle"), not(falsy(selectedId))),
      truthy(selectedId),
    );
    const platform = createPlatform();

    expect(platform.context.evaluate(expression)).toBe(false);
    platform.context.batch(() => {
      platform.context.set(focused, true);
      platform.context.set(selectedId, "cue-42");
      platform.context.set(mode, "subtitle");
    });
    expect(platform.context.evaluate(expression)).toBe(true);
  });

  test("batches key and expression notifications to final values", () => {
    const first = createContextKey({ id: "first", defaultValue: false });
    const second = createContextKey({ id: "second", defaultValue: false });
    const expression = and(first, second);
    const platform = createPlatform();
    const keyValues: boolean[] = [];
    const expressionValues: boolean[] = [];
    platform.context.select(first).subscribe((next) => keyValues.push(next));
    platform.context.select(expression).subscribe((next) => expressionValues.push(next));

    platform.context.batch(() => {
      platform.context.set(first, true);
      platform.context.set(second, true);
      platform.context.set(first, false);
      platform.context.set(first, true);
    });

    expect(keyValues).toEqual([true]);
    expect(expressionValues).toEqual([true]);
  });

  test("binds domain-store projections immediately and disposes with the plugin", async () => {
    const selectedId = createContextKey<string | undefined>({
      id: "subtitle.selected",
      defaultValue: undefined,
    });
    const state = createStore({ selectedId: "cue-1" as string | undefined });
    const plugin = createPlugin({
      id: "binding",
      setup({ context }) {
        context.bind({
          key: selectedId,
          store: state,
          select: (value) => value.selectedId,
        });
        return { expose: { selectedId } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(platform.context.get(selectedId)).toBe("cue-1");
    state.update((value) => {
      value.selectedId = "cue-2";
    });
    expect(platform.context.get(selectedId)).toBe("cue-2");

    await platform.dispose();
    expect(platform.context.get(selectedId)).toBeUndefined();
    state.update((value) => {
      value.selectedId = "cue-3";
    });
    expect(platform.context.get(selectedId)).toBeUndefined();
    state.dispose();
  });

  test("rejects duplicate key identifiers with ownership and defaults", async () => {
    const firstKey = createContextKey({
      id: "duplicate",
      defaultValue: false,
    });
    const secondKey = createContextKey({
      id: "duplicate",
      defaultValue: true,
    });
    const first = createPlugin({
      id: "first",
      setup() {
        return { expose: { firstKey } };
      },
    });
    const second = createPlugin({
      id: "second",
      setup() {
        return { expose: { secondKey } };
      },
    });
    const platform = createPlatform({ plugins: [first, second] });

    try {
      await platform.start();
      throw new Error("Expected startup failure");
    } catch (error) {
      expect(error).toBeInstanceOf(PlatformStartupError);
      const failure = (error as PlatformStartupError).failures.get("second");
      const setupError =
        failure?.phase === "failed" && failure.error instanceof PluginSetupError
          ? failure.error
          : undefined;
      expect(setupError?.cause).toBeInstanceOf(DuplicateContextKeyIdError);
      expect(setupError?.cause).toMatchObject({
        existingOwnerId: "first",
        newOwnerId: "second",
        existingDefault: false,
        newDefault: true,
      });
    }
  });
});
