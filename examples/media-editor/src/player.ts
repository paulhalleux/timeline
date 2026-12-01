import { type FrameRate, framesToSeconds, secondsToFrame } from "@timeline/core";

/** What a player tells of itself. */
export interface PlayerState {
  readonly frame: number;
  readonly playing: boolean;
}

/**
 * A player, as a media element is one: it has its own clock, and says which frame it shows. The timeline
 * only reads it, and asks it to seek.
 */
export class Player {
  readonly #rate: FrameRate;
  readonly #listeners = new Set<() => void>();
  #state: PlayerState = { frame: 0, playing: false };
  #duration = 0;
  // Where it was, in seconds, when it last started or was sought.
  #from = { seconds: 0, at: 0 };
  #tick = 0;

  constructor(rate: FrameRate) {
    this.#rate = rate;
  }

  readonly getState = (): PlayerState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  };

  /** Says how many frames there are to play. */
  setDuration(frames: number): void {
    this.#duration = frames;
  }

  seek(frame: number): void {
    const target = Math.max(0, frame);
    this.#from = { seconds: framesToSeconds(target, this.#rate), at: performance.now() };
    this.#set({ frame: target });
  }

  play(): void {
    if (this.#state.frame >= this.#duration) this.seek(0);

    this.seek(this.#state.frame);
    this.#set({ playing: true });
    cancelAnimationFrame(this.#tick);
    this.#tick = requestAnimationFrame(this.#advance);
  }

  pause(): void {
    cancelAnimationFrame(this.#tick);
    this.#set({ playing: false });
  }

  readonly #advance = (now: number): void => {
    const seconds = this.#from.seconds + Math.max(0, now - this.#from.at) / 1_000;
    const frame = Math.min(this.#duration, secondsToFrame(seconds, this.#rate));
    this.#set({ frame });

    if (frame >= this.#duration) this.pause();
    else this.#tick = requestAnimationFrame(this.#advance);
  };

  #set(changes: Partial<PlayerState>): void {
    const next = { ...this.#state, ...changes };
    if (next.frame === this.#state.frame && next.playing === this.#state.playing) return;

    this.#state = next;
    for (const listener of this.#listeners) listener();
  }
}
