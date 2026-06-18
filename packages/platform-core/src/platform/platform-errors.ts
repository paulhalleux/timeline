/**
 * Error thrown when starting a platform that has already been disposed.
 */
export class PlatformDisposedError extends Error {
  constructor() {
    super("Cannot start a disposed platform");
    this.name = "PlatformDisposedError";
  }
}
