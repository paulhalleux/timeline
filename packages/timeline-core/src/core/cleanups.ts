/** What a timeline releases. */
export interface Cleanups {
  /** Registers a cleanup. */
  readonly add: (cleanup: () => void) => void;
  /** Runs the cleanups, the last registered first, once. */
  readonly run: () => void;
}

/**
 * @returns Cleanups, none registered yet.
 */
export const createCleanups = (): Cleanups => {
  const registered: (() => void)[] = [];

  return {
    add: (cleanup) => {
      registered.push(cleanup);
    },
    run: () => {
      // One that throws does not stop the others.
      const errors: unknown[] = [];
      for (const cleanup of registered.splice(0).toReversed()) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }

      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, "Several cleanups failed.");
    },
  };
};
