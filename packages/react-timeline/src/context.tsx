import { createContext, type ReactNode, useContext } from "react";

/**
 * Shares a timeline with components through a React context.
 *
 * @typeParam Subject - The timeline's type, as the application creates it.
 */
export interface TimelineContext<Subject> {
  /**
   * Gives a timeline to the components inside it.
   *
   * @param props - The timeline, and the components.
   * @returns The provider.
   * @remarks It does not own the timeline, and never disposes of it.
   */
  readonly TimelineProvider: (props: {
    readonly timeline: Subject;
    readonly children?: ReactNode;
  }) => ReactNode;
  /**
   * Reads the timeline the nearest provider of the same context gives.
   *
   * @returns The timeline.
   * @throws Error outside a provider.
   */
  readonly useTimelineContext: () => Subject;
}

/**
 * Creates the context an application shares its timeline through.
 *
 * @typeParam Subject - The timeline's type.
 * @returns The provider, and the hook reading the timeline it gives. Create them once, in a module.
 *
 * @example
 * ```tsx
 * export const { TimelineProvider, useTimelineContext } =
 *   createTimelineContext<Timeline<typeof features>>();
 * ```
 */
export const createTimelineContext = <Subject,>(): TimelineContext<Subject> => {
  const Context = createContext<{ readonly timeline: Subject } | undefined>(undefined);

  return {
    TimelineProvider: ({ timeline, children }) => (
      <Context.Provider value={{ timeline }}>{children}</Context.Provider>
    ),
    useTimelineContext: () => {
      const value = useContext(Context);
      if (value === undefined) {
        throw new Error("useTimelineContext must be used inside its TimelineProvider.");
      }

      return value.timeline;
    },
  };
};
