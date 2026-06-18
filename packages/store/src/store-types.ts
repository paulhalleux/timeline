import type { WritableDraft } from "immer";

import type { Disposable } from "./disposable";
import type { TransactionCoordinator } from "./transaction-coordinator";

export type StoreListener<TState> = (nextState: TState, previousState: TState) => void;

export interface SelectorSubscriptionOptions<TSelected> {
  equality?: (left: TSelected, right: TSelected) => boolean;
  fireImmediately?: boolean;
}

export interface ReadonlyStore<TState> {
  get(): TState;
  select<TResult>(selector: (state: TState) => TResult): TResult;
  subscribe(listener: StoreListener<TState>): Disposable;
  subscribeSelector<TSelected>(
    selector: (state: TState) => TSelected,
    listener: (next: TSelected, previous: TSelected) => void,
    options?: SelectorSubscriptionOptions<TSelected>,
  ): Disposable;
  subscribeNotify(listener: () => void): Disposable;
}

export interface WritableStore<TState> extends ReadonlyStore<TState>, Disposable {
  set(nextState: TState): void;
  update(updater: (draft: WritableDraft<TState>) => void): void;
  transaction<TResult>(callback: () => TResult): TResult;
  readonly(): ReadonlyStore<TState>;
}

export interface StoreOptions<TState> {
  coordinator?: TransactionCoordinator;
  equality?: (left: TState, right: TState) => boolean;
  name?: string;
}
