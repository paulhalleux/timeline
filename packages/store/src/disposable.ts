/**
 * Represents a resource or registration that can be released deterministically.
 *
 * Implementations must make repeated calls to {@link Disposable.dispose} safe.
 */
export interface Disposable {
  /**
   * Releases the owned resource.
   *
   * Calling this method more than once has no additional effect.
   */
  dispose(): void;
}

/**
 * Creates an idempotent disposable around a cleanup callback.
 *
 * @param dispose - Cleanup callback invoked at most once.
 * @returns A disposable that runs the callback on its first disposal.
 */
export const disposable = (dispose: () => void): Disposable => {
  let disposed = false;

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      dispose();
    },
  };
};
