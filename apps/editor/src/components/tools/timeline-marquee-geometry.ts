/** Horizontal bounds used by timeline marquee hit testing. */
export interface TimelineHorizontalBounds {
  readonly left: number;
  readonly right: number;
}

/**
 * Checks whether an item intersects a horizontal marquee range.
 * @param bounds - Item bounds in viewport coordinates.
 * @param start - First marquee coordinate.
 * @param end - Second marquee coordinate.
 * @returns Whether the item and marquee overlap.
 */
export const intersectsTimelineMarquee = (
  bounds: TimelineHorizontalBounds,
  start: number,
  end: number,
): boolean => bounds.right >= Math.min(start, end) && bounds.left <= Math.max(start, end);
