import {
  defineModel,
  defineTimelineFeature,
  featureOptions,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import { type KeyBinding, type KeyInput, matchesKey } from "./keys.ts";

/**
 * Something people can do, by a menu, a palette or a key: a label, and a way to run an operation of the
 * timeline.
 *
 * @typeParam Timeline - What it runs on: the state, options and members it reads.
 * @remarks It describes an operation, and holds no logic of its own: the operation is called without it.
 */
export interface TimelineCommand<Timeline extends TimelineCore = TimelineCore> {
  /** Unique id, such as `"history.undo"`. */
  readonly id: string;
  /** What menus and palettes show. */
  readonly label: string;
  /** What it is listed under. */
  readonly category?: string;
  /** Keys that run it. */
  readonly keys?: readonly KeyBinding[];
  /**
   * @param timeline - The timeline.
   * @returns Whether it can run now; always without it.
   */
  isEnabled?(timeline: Timeline): boolean;
  /**
   * @param timeline - The timeline.
   */
  execute(timeline: Timeline): void;
}

/** Options of {@link commandsFeature}. */
export interface CommandsOptions {
  /**
   * Commands, in the order menus list them, and keys are matched: the application's, then those features
   * contribute. The first with an id counts, in the place of the last: the application replaces one by
   * giving another of its id.
   */
  readonly commands?: readonly TimelineCommand[] | undefined;
}

/** Members {@link commandsFeature} adds to a timeline. */
export interface CommandsApi {
  /**
   * @returns The commands, in order, one per id.
   */
  getCommands(): readonly TimelineCommand[];
  /**
   * @param id - Command id.
   * @returns Whether it exists, and can run now.
   */
  canExecuteCommand(id: string): boolean;
  /**
   * @param id - Command id.
   * @returns Whether it ran.
   */
  executeCommand(id: string): boolean;
  /**
   * Runs the first command a key runs that can run now.
   *
   * @param input - The key pressed.
   * @returns Whether one ran.
   */
  handleKey(input: KeyInput): boolean;
}

/** What commands are read from. */
type CommandsTimeline = TimelineCore<TimelineTrack, TimelineItem, object, CommandsOptions>;

/** Reads the commands, by id. */
const getCommands = defineModel(
  (timeline: CommandsTimeline): ReadonlyMap<string, TimelineCommand> => {
    const byId = new Map<string, TimelineCommand>();

    for (const command of timeline.getOption("commands") ?? []) {
      // One that replaces another goes where the other is.
      const replacing = byId.get(command.id);
      byId.delete(command.id);
      byId.set(command.id, replacing ?? command);
    }

    return byId;
  },
);

/** Reads the commands, in order. */
const getCommandList = defineModel((timeline: CommandsTimeline): readonly TimelineCommand[] =>
  Object.freeze([...getCommands(timeline).values()]),
);

/**
 * Commands: operations of the timeline as entries for menus, palettes and keys.
 *
 * @remarks It imports none: each comes from a feature contributing it.
 */
export const commandsFeature: TimelineFeature<{
  readonly options: CommandsOptions;
  readonly api: CommandsApi;
}> = defineTimelineFeature({
  name: "commands",
  options: featureOptions<CommandsOptions>(),
  createTimeline: (timeline): CommandsApi => {
    const isEnabled = (command: TimelineCommand): boolean => command.isEnabled?.(timeline) ?? true;

    const run = (command: TimelineCommand | undefined): boolean => {
      if (command === undefined || !isEnabled(command)) return false;

      command.execute(timeline);

      return true;
    };

    return {
      getCommands: () => getCommandList(timeline),
      canExecuteCommand: (id) => {
        const command = getCommands(timeline).get(id);

        return command !== undefined && isEnabled(command);
      },
      executeCommand: (id) => run(getCommands(timeline).get(id)),
      handleKey: (input) =>
        run(
          getCommandList(timeline).find(
            (command) =>
              (command.keys ?? []).some((key) => matchesKey(key, input)) && isEnabled(command),
          ),
        ),
    };
  },
});
