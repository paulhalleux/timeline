/** What lanes are assigned to: a half-open interval. */
export interface LaneInterval {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

/** Lanes assigned to intervals. */
export interface LaneAssignment {
  /** Lane of each interval, by id. */
  readonly lanes: ReadonlyMap<string, number>;
  /** Component of each interval, by id: those connected by overlaps share one. */
  readonly components: ReadonlyMap<string, number>;
  /** How many lanes each component takes. */
  readonly componentLanes: readonly number[];
  /** How many lanes they take at most. */
  readonly laneCount: number;
}

/** A queue giving its least entry first. */
class PriorityQueue<Entry> {
  readonly #entries: Entry[] = [];
  readonly #compare: (left: Entry, right: Entry) => number;

  /**
   * @param compare - Orders entries.
   */
  constructor(compare: (left: Entry, right: Entry) => number) {
    this.#compare = compare;
  }

  /**
   * @returns The least entry, left in the queue.
   */
  peek(): Entry | undefined {
    return this.#entries[0];
  }

  /**
   * @param entry - An entry to add.
   */
  push(entry: Entry): void {
    this.#entries.push(entry);
    let index = this.#entries.length - 1;

    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!this.#swapIfLess(index, parent)) return;
      index = parent;
    }
  }

  /**
   * @returns The least entry, taken from the queue.
   */
  pop(): Entry | undefined {
    const [least] = this.#entries;
    const last = this.#entries.pop();
    if (last === undefined || this.#entries.length === 0) return least;

    this.#entries[0] = last;
    let index = 0;

    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      const child = this.#isLess(right, left) ? right : left;
      if (!this.#swapIfLess(child, index)) return least;
      index = child;
    }
  }

  #isLess(index: number, other: number): boolean {
    const entry = this.#entries[index];
    const otherEntry = this.#entries[other];

    return entry !== undefined && otherEntry !== undefined && this.#compare(entry, otherEntry) < 0;
  }

  #swapIfLess(index: number, other: number): boolean {
    const entry = this.#entries[index];
    const otherEntry = this.#entries[other];
    if (entry === undefined || otherEntry === undefined) return false;
    if (!this.#isLess(index, other)) return false;

    this.#entries[index] = otherEntry;
    this.#entries[other] = entry;

    return true;
  }
}

/**
 * Orders intervals by start, then end, then id, whatever order they are given in.
 *
 * @param left - An interval.
 * @param right - Another.
 * @returns Which comes first.
 */
export const compareIntervals = (left: LaneInterval, right: LaneInterval): number => {
  if (left.start !== right.start) return left.start - right.start;
  if (left.end !== right.end) return left.end - right.end;
  if (left.id === right.id) return 0;

  return left.id < right.id ? -1 : 1;
};

/**
 * Assigns lanes to intervals, so that those in the same lane do not overlap.
 *
 * @param intervals - The intervals, in any order. Those that only touch do not overlap.
 * @returns The lanes: each interval takes the first one free when it starts. It costs
 * O(n log n), and is the same whatever the order of the intervals.
 */
export const assignLanes = (intervals: readonly LaneInterval[]): LaneAssignment => {
  const lanes = new Map<string, number>();
  const components = new Map<string, number>();
  const componentLanes: number[] = [];
  const occupied = new PriorityQueue<{ readonly lane: number; readonly end: number }>(
    (left, right) => left.end - right.end || left.lane - right.lane,
  );
  const free = new PriorityQueue<number>((left, right) => left - right);
  let opened = 0;
  let componentEnd = -Infinity;

  for (const { id, start, end } of intervals.toSorted(compareIntervals)) {
    for (
      let next = occupied.peek();
      next !== undefined && next.end <= start;
      next = occupied.peek()
    ) {
      occupied.pop();
      free.push(next.lane);
    }

    // Nothing before it goes on: another component begins, in lanes that are all free.
    if (start >= componentEnd) componentLanes.push(0);
    componentEnd = Math.max(componentEnd, end);

    const lane = free.pop() ?? opened;
    if (lane === opened) opened += 1;
    occupied.push({ lane, end });

    const component = componentLanes.length - 1;
    lanes.set(id, lane);
    components.set(id, component);
    componentLanes[component] = Math.max(componentLanes[component] ?? 0, lane + 1);
  }

  return { lanes, components, componentLanes, laneCount: opened };
};

/**
 * Finds how many lanes each interval can take, those below its own staying free for all of its time.
 *
 * @param intervals - The intervals.
 * @param assignment - Their lanes.
 * @param getLaneCount - How many lanes there are for an interval.
 * @returns How many lanes each takes, its own included, by id.
 */
export const expandLanes = (
  intervals: readonly LaneInterval[],
  { lanes }: LaneAssignment,
  getLaneCount: (id: string) => number,
): ReadonlyMap<string, number> => {
  const byLane = new Map<number, LaneInterval[]>();
  for (const interval of intervals.toSorted(compareIntervals)) {
    const lane = lanes.get(interval.id) ?? 0;
    const others = byLane.get(lane);
    if (others === undefined) byLane.set(lane, [interval]);
    else others.push(interval);
  }

  /** Tells whether a lane is free: its intervals are in order, and share no time. */
  const isFree = (lane: number, { start, end }: LaneInterval): boolean => {
    const others = byLane.get(lane) ?? [];
    let low = 0;
    let high = others.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((others[middle]?.end ?? Infinity) <= start) low = middle + 1;
      else high = middle;
    }

    return (others[low]?.start ?? Infinity) >= end;
  };

  return new Map(
    intervals.map((interval) => {
      const lane = lanes.get(interval.id) ?? 0;
      const count = getLaneCount(interval.id);
      let span = 1;
      while (lane + span < count && isFree(lane + span, interval)) span += 1;

      return [interval.id, span];
    }),
  );
};
