import type { WritableDraft } from "immer";

import type { Disposable } from "./disposable";

export type StoreListener<TState> = (nextState: TState, previousState: TState) => void;

export interface ReadonlyStore<TState> {
  get(): TState;
  select<TResult>(selector: (state: TState) => TResult): TResult;
  subscribe(listener: StoreListener<TState>): Disposable;
  subscribeNotify(listener: () => void): Disposable;
}

export interface WritableStore<TState> extends ReadonlyStore<TState>, Disposable {
  set(nextState: TState): void;
  update(updater: (draft: WritableDraft<TState>) => void): void;
  readonly(): ReadonlyStore<TState>;
}

export interface StoreOptions<TState> {
  equality?: (left: TState, right: TState) => boolean;
  name?: string;
}
