/** Rectangular bounds used by timeline marquee hit testing. */
export interface TimelineSelectionBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Checks whether an item intersects a free-form selection rectangle.
 * @param bounds - Item bounds in viewport coordinates.
 * @param selection - Selection bounds in viewport coordinates.
 * @returns Whether the item and marquee overlap.
 */
export const intersectsTimelineMarquee = (
  bounds: TimelineSelectionBounds,
  selection: TimelineSelectionBounds,
): boolean =>
  bounds.right >= selection.left &&
  bounds.left <= selection.right &&
  bounds.bottom >= selection.top &&
  bounds.top <= selection.bottom;
