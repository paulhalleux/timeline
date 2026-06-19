import { useTimelineStore } from "@ptl/timeline-react";

/** Vertical guide displayed while a timeline edit is snapped to a target. */
export const TimelineSnapGuide = ({ position }: { readonly position: number | undefined }) => {
  const left = useTimelineStore((timeline) => {
    if (position === undefined) return undefined;
    return timeline.unitToPx(position - timeline.getBounds().start);
  });

  if (left === undefined) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 z-30 w-px bg-primary shadow-[0_0_5px_hsl(var(--primary)/0.7)]"
      style={{ left }}
    />
  );
};
