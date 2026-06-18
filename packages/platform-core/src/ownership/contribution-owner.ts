import type { Disposable } from "@ptl/store";

/** A synchronous or asynchronous cleanup callback. */
export type DisposeCallback = () => void | Promise<void>;

/** A resource accepted by a {@link ContributionOwner}. */
export type OwnedResource = Disposable | AsyncDisposable | DisposeCallback;

/** Indicates that a resource was registered after its owner was disposed. */
export class OwnerDisposedError extends Error {
  /** Creates an ownership lifecycle error. */
  constructor() {
    super("Cannot add a resource to a disposed contribution owner");
    this.name = "OwnerDisposedError";
  }
}

/**
 * Ownership scope used by a plugin to register disposable resources.
 *
 * Resources are released in reverse registration order when plugin activation
 * rolls back or the plugin is deactivated.
 */
export interface ContributionOwner extends AsyncDisposable {
  /** Whether this owner has started or completed disposal. */
  readonly disposed: boolean;

  /**
   * Adds a disposable resource to this owner.
   *
   * @param resource - Resource released with the plugin.
   * @returns The same resource for convenient inline registration.
   * @throws {@link OwnerDisposedError} If this owner is already disposed.
   */
  add<TResource extends OwnedResource>(resource: TResource): TResource;

  /**
   * Creates a nested owner that is automatically disposed by this owner.
   *
   * A child can be disposed early without affecting its parent.
   *
   * @param name - Optional diagnostic name reserved for inspection tooling.
   * @returns A new child ownership scope.
   */
  child(name?: string): ContributionOwner;

  /**
   * Releases all resources sequentially in reverse registration order.
   *
   * Every disposer is attempted. If cleanup fails, disposal rejects with an
   * {@link AggregateError} after the remaining resources have been released.
   */
  dispose(): Promise<void>;
}

/**
 * Converts an owned resource to its cleanup callback.
 *
 * @param resource - Registered resource or callback.
 * @returns A callback that releases the resource.
 */
const getDisposeCallback = (resource: OwnedResource): DisposeCallback => {
  if (typeof resource === "function") return resource;
  if (Symbol.asyncDispose in resource) {
    return () => Promise.resolve(resource[Symbol.asyncDispose]());
  }
  return () => resource.dispose();
};

/**
 * Creates a LIFO ownership scope.
 *
 * @param _name - Optional diagnostic name reserved for future inspection.
 * @returns A new contribution owner.
 * @internal
 */
export const createContributionOwner = (_name?: string): ContributionOwner => {
  const resources: DisposeCallback[] = [];
  let disposed = false;
  let disposePromise: Promise<void> | undefined;

  return {
    get disposed() {
      return disposed;
    },

    add<TResource extends OwnedResource>(resource: TResource): TResource {
      if (disposed) {
        throw new OwnerDisposedError();
      }
      resources.push(getDisposeCallback(resource));
      return resource;
    },

    child(name?: string): ContributionOwner {
      const child = createContributionOwner(name);
      this.add(child);
      return child;
    },

    dispose(): Promise<void> {
      if (disposePromise) return disposePromise;
      if (disposed) return Promise.resolve();
      disposed = true;

      disposePromise = (async () => {
        const errors: unknown[] = [];
        for (const dispose of resources.toReversed()) {
          try {
            await dispose();
          } catch (error) {
            errors.push(error);
          }
        }
        resources.length = 0;

        if (errors.length > 0) {
          throw new AggregateError(errors, "Contribution owner disposal failed");
        }
      })();

      return disposePromise;
    },

    [Symbol.asyncDispose](): Promise<void> {
      return this.dispose();
    },
  };
};
