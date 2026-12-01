import type { ReactNode } from "react";

import type { AggregateData, IntervalData, TimelineItem } from "@timeline/core";
import type { ItemRendererProps } from "@timeline/ui";

/** Statuses, with a sign of their own: they are not told by color alone. */
const SIGNS: Readonly<Record<string, string>> = { running: "▸", succeeded: "✓", failed: "✕" };

/**
 * @param data - Payload of an item.
 * @returns Its status.
 */
const getStatus = (data: object): string =>
  "status" in data && typeof data.status === "string" ? data.status : "running";

/**
 * Draws an attempt.
 *
 * @param props - The attempt.
 * @returns The bar.
 */
export const Attempt = ({
  item: { id, data },
}: ItemRendererProps<TimelineItem<"interval", IntervalData>>): ReactNode => {
  const status = getStatus(data);

  return (
    <div className="tl-bar attempt" data-status={status} title={`${data.label ?? id}, ${status}`}>
      <span className="tl-bar-label">
        {SIGNS[status]} {data.label}
      </span>
    </div>
  );
};

/**
 * Draws how many attempts there are along time, in place of hidden tracks.
 *
 * @param props - The summary.
 * @returns The bars.
 */
export const Density = ({
  item: { data },
  view: { drawn },
}: ItemRendererProps<TimelineItem<"aggregate", AggregateData>>): ReactNode => {
  const levels = data.levels ?? [];
  const highest = Math.max(1, ...levels);
  const length = (data.end - data.start) / Math.max(1, levels.length);
  // Only what is in sight is drawn, however far it extends.
  const first = (drawn.start - data.start) / length;
  const count = Math.max(0, (drawn.end - drawn.start) / length);
  const path = levels
    .map((level, index) => `M${index} ${highest}v${-level}h0.9v${level}z`)
    .join("");

  return (
    <svg
      className="density"
      preserveAspectRatio="none"
      viewBox={`${first} 0 ${count} ${highest}`}
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
};
