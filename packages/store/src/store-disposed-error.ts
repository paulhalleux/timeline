/**
 * Error thrown when an operation requires a store that has already been disposed.
 *
 * Reads remain available after disposal, but writes and new subscriptions throw
 * this error. When the store was created with a debug name, the name is included
 * in both the message and {@link StoreDisposedError.storeName}.
 */
export class StoreDisposedError extends Error {
  /** Optional debug name assigned when the store was created. */
  readonly storeName?: string;

  /**
   * @param storeName - Optional debug name of the disposed store.
   */
  constructor(storeName?: string) {
    super(storeName ? `Store "${storeName}" has been disposed` : "Store has been disposed");
    this.name = "StoreDisposedError";
    this.storeName = storeName;
  }
}
