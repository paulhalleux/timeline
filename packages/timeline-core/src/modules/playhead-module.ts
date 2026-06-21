import { createStore, type WritableStore } from "@ptl/store";

import { type TimelineApi } from "../timeline";
import { type TimelineModule } from "../timeline-module";

export type CreatePlayheadOptions = {
  initialPosition?: number;
  followPlayhead?: boolean;
};

export type PlayheadState = {
  position: number;
  isPlaying: boolean;
};

export type PlayheadApi = {
  getStore(): WritableStore<PlayheadState>;
  setPosition(position: number): void;
  getPosition(): number;
  setFollowPlayhead(follow: boolean): void;
  getFollowPlayhead(): boolean;
  moveForward(delta: number): void;
  moveBackward(delta: number): void;
  play(delta: number): void;
  pause(): void;
};

export class PlayheadModule implements TimelineModule<PlayheadApi> {
  static id = "PlayheadModule";

  private readonly store: WritableStore<PlayheadState>;
  private rafId: number | null = null;
  private playbackRate = 1;

  private unsubscribers: Array<() => void> = [];
  private timeline?: TimelineApi;

  private followPlayhead: boolean;

  constructor(options: CreatePlayheadOptions = {}) {
    this.store = createStore<PlayheadState>({
      position: options.initialPosition ?? 0,
      isPlaying: false,
    });
    this.followPlayhead = options.followPlayhead ?? false;
  }

  // Static Methods

  /**
   * Gets the ViewportDragModule instance from the given TimelineApi.
   * @param timeline
   */
  static for(timeline: TimelineApi): PlayheadModule {
    return timeline.getModule(this);
  }

  // Lifecycle Methods

  /**
   * Attach the PlayheadModule to a TimelineApi instance.
   * @param timeline - The TimelineApi instance to attach to.
   */
  attach(timeline: TimelineApi): void {
    this.timeline = timeline;
  }

  /**
   * Detach the PlayheadModule from the TimelineApi instance.
   */
  detach(): void {
    this.unsubscribers.forEach((unsub) => unsub());
    this.unsubscribers = [];
    this.timeline = undefined;
  }

  /**
   * Get the PlayheadModule's store.
   * @returns The Store containing the PlayheadState.
   */
  getStore(): WritableStore<PlayheadState> {
    return this.store;
  }

  // API Methods

  /**
   * Set the playhead position.
   * @param unit - The new position in units.
   */
  setPosition(unit: number): void {
    if (!this.timeline) return;
    this.store.update((state) => {
      state.position = Math.max(0, unit);
    });
  }

  /**
   * Get the current playhead position.
   * @returns The current position in units.
   */
  getPosition(): number {
    if (!this.timeline) return 0;
    return this.store.select((state) => state.position);
  }

  /**
   * Configures whether playback keeps the playhead centered in the visible range.
   * @param follow - Whether the viewport should follow the playhead.
   */
  setFollowPlayhead(follow: boolean): void {
    this.followPlayhead = follow;
  }

  /**
   * Gets whether playback currently follows the playhead.
   * @returns Whether viewport following is enabled.
   */
  getFollowPlayhead(): boolean {
    return this.followPlayhead;
  }

  /**
   * Move the playhead forward by a specified delta.
   * @param delta - The amount to move forward in units.
   */
  moveForward(delta: number): void {
    const currentPosition = this.getPosition();
    this.setPosition(currentPosition + delta);
  }

  /**
   * Move the playhead backward by a specified delta.
   * @param delta - The amount to move backward in units.
   */
  moveBackward(delta: number): void {
    const currentPosition = this.getPosition();
    this.setPosition(currentPosition - delta);
  }

  /**
   * Start playing the playhead, moving it forward continuously.
   * @param rate - Playback rate multiplier.
   */
  play(rate: number): void {
    this.playbackRate = rate;
    if (this.rafId !== null) return; // Already playing
    let lastTime: number | null = null;
    const step = (time: number) => {
      if (lastTime !== null) {
        const elapsed = time - lastTime;
        this.moveForward(elapsed * this.playbackRate);
        // Auto-follow logic
        if (this.followPlayhead && this.timeline) {
          const visibleRange = this.timeline.getVisibleRange();
          const playheadPos = this.getPosition();
          this.timeline.setCurrentPosition(Math.max(0, playheadPos - visibleRange / 2));
        }
      }
      lastTime = time;
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);

    this.setPlaying(true);
  }

  /**
   * Pause the playhead, stopping its continuous movement.
   */
  pause(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.setPlaying(false);
  }

  /**
   * Set the playing state of the playhead.
   * @param isPlaying - Whether the playhead is playing.
   * @private
   */
  private setPlaying(isPlaying: boolean): void {
    if (!this.timeline) return;
    this.store.update((state) => {
      state.isPlaying = isPlaying;
    });
  }
}
