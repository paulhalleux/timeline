import { describe, expect, test } from "bun:test";

import {
  ActionDisabledError,
  and,
  createAction,
  createContextKey,
  createPlatform,
  createPlugin,
  createToggleAction,
  DuplicateActionError,
  PlatformStartupError,
  PluginSetupError,
  UnknownActionError,
} from "../index";

describe("action runtime", () => {
  test("executes typed actions with bound plugin dependencies", async () => {
    const base = createPlugin({
      id: "base",
      setup() {
        return {
          expose: {
            split(input: { cueId: string; time: number }) {
              return {
                leftCueId: `${input.cueId}:left`,
                rightCueId: `${input.cueId}:right`,
              };
            },
          },
        };
      },
    });
    const splitCue = createAction<
      { cueId: string; time: number },
      { leftCueId: string; rightCueId: string }
    >({
      id: "subtitle.splitCue",
      title: "Split cue",
      handler({ input, dependencies, source }) {
        expect(source).toEqual({ type: "api" });
        return dependencies.get(base).split(input);
      },
    });
    const feature = createPlugin({
      id: "feature",
      dependencies: [base] as const,
      setup({ actions }) {
        actions.register(splitCue);
        return { expose: { actions: { splitCue } } };
      },
    });
    const platform = createPlatform({ plugins: [feature, base] });

    await platform.start();
    const result = await platform.actions.execute(splitCue, {
      cueId: "cue-42",
      time: 12_500,
    });

    expect(result.leftCueId).toBe("cue-42:left");
    expect(result.rightCueId).toBe("cue-42:right");
    await platform.dispose();
  });

  test("prevents handlers from accessing undeclared plugins", async () => {
    const undeclared = createPlugin({
      id: "undeclared",
      setup() {
        return { expose: { value: 1 } };
      },
    });
    const action = createAction({
      id: "restricted",
      title: "Restricted",
      handler({ dependencies }) {
        return dependencies.get(undeclared).value;
      },
    });
    const owner = createPlugin({
      id: "owner",
      setup({ actions }) {
        actions.register(action);
        return { expose: { action } };
      },
    });
    const platform = createPlatform({ plugins: [owner, undeclared] });

    await platform.start();
    await expect(platform.actions.execute(action)).rejects.toThrow(
      'Plugin "undeclared" is not active',
    );
    await platform.dispose();
  });

  test("supports void-input actions without explicit undefined", async () => {
    let saves = 0;
    const save = createAction({
      id: "file.save",
      title: "Save",
      handler() {
        saves += 1;
      },
    });
    const plugin = createPlugin({
      id: "file",
      setup({ actions }) {
        actions.register(save);
        return { expose: { save } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    await platform.actions.execute(save);

    expect(saves).toBe(1);
    await platform.dispose();
  });

  test("reacts to enabled, visible, and checked context expressions", async () => {
    const focused = createContextKey({
      id: "editor.focused",
      defaultValue: false,
    });
    const selected = createContextKey({
      id: "subtitle.selected",
      defaultValue: false,
    });
    const timelineVisible = createContextKey({
      id: "timeline.visible",
      defaultValue: false,
    });
    const toggle = createToggleAction({
      id: "view.timeline",
      title: "Timeline",
      enabled: and(focused, selected),
      visible: focused,
      checked: timelineVisible,
      handler() {},
    });
    const plugin = createPlugin({
      id: "view",
      setup({ actions }) {
        actions.register(toggle);
        return { expose: { focused, selected, timelineVisible, toggle } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    const states: unknown[] = [];
    const state = platform.actions.getState(toggle);
    state.subscribe((next) => states.push(next));
    expect(state.get()).toEqual({
      visible: false,
      enabled: false,
      checked: false,
    });

    platform.context.batch(() => {
      platform.context.set(focused, true);
      platform.context.set(selected, true);
      platform.context.set(timelineVisible, true);
    });
    expect(state.get()).toEqual({
      visible: true,
      enabled: true,
      checked: true,
    });
    expect(states).toHaveLength(1);
    await platform.dispose();
  });

  test("rejects disabled actions before invoking their handler", async () => {
    const enabled = createContextKey({
      id: "enabled",
      defaultValue: false,
    });
    let invocations = 0;
    const action = createAction({
      id: "disabled",
      title: "Disabled",
      enabled,
      handler() {
        invocations += 1;
      },
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions }) {
        actions.register(action);
        return { expose: { enabled, action } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    expect(() => platform.actions.start(action)).toThrow(ActionDisabledError);
    await expect(platform.actions.execute(action)).rejects.toBeInstanceOf(ActionDisabledError);
    expect(invocations).toBe(0);
    await platform.dispose();
  });

  test("supports cancellation and aborts executions on owner disposal", async () => {
    let started!: () => void;
    const didStart = new Promise<void>((resolve) => {
      started = resolve;
    });
    const action = createAction<void, void>({
      id: "long",
      title: "Long",
      async handler({ signal }) {
        started();
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        });
      },
    });
    const plugin = createPlugin({
      id: "owner",
      setup({ actions }) {
        actions.register(action);
        return { expose: { action } };
      },
    });
    const platform = createPlatform({ plugins: [plugin] });

    await platform.start();
    const execution = platform.actions.start(action);
    await didStart;
    const dispose = platform.dispose();

    await expect(execution.result).rejects.toBeInstanceOf(UnknownActionError);
    await dispose;
    expect(() => platform.actions.start(action)).toThrow(UnknownActionError);
  });

  test("rejects duplicate action identifiers before becoming ready", async () => {
    const firstAction = createAction({
      id: "duplicate",
      title: "First",
      handler() {},
    });
    const secondAction = createAction({
      id: "duplicate",
      title: "Second",
      handler() {},
    });
    const first = createPlugin({
      id: "first",
      setup({ actions }) {
        actions.register(firstAction);
        return { expose: {} };
      },
    });
    const second = createPlugin({
      id: "second",
      setup({ actions }) {
        actions.register(secondAction);
        return { expose: {} };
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
      expect(setupError?.cause).toBeInstanceOf(DuplicateActionError);
    }
  });
});
