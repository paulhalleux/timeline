import type { CSSProperties, ReactNode } from "react";

import type {
  AnyRecords,
  FocusApi,
  LayoutApi,
  OverlaysApi,
  Resolve,
  SelectionApi,
  TimelineCore,
  TimelineItem,
  TimelineItemOf,
  TimelineTrack,
  TimelineTrackOf,
  ViewApi,
  ViewItem,
  ViewOverlay,
  ViewportApi,
  ViewportState,
  VisibilityApi,
} from "@timeline/core";

/**
 * What can be drawn: any timeline with these members, whichever features bring them.
 *
 * @remarks The renderer knows no other feature: tracks hidden, nested or outlined, items computed,
 * lanes and overlays are what the timeline says.
 */
export type DrawnTimeline = TimelineCore<TimelineTrack, TimelineItem, ViewportState> &
  Resolve<
    ViewportApi & VisibilityApi & LayoutApi & ViewApi & SelectionApi & FocusApi & OverlaysApi,
    AnyRecords
  >;

/**
 * What an item is drawn with.
 *
 * @typeParam Item - The items.
 */
export interface ItemRendererProps<Item extends TimelineItem = TimelineItem> {
  readonly item: Item;
  /** Where it is, and what of it is out of sight. */
  readonly view: ViewItem;
  readonly selected: boolean;
  /** Whether keys act on it. */
  readonly focused: boolean;
  /** What is particular to it, as features tell, such as `"preview"` or `"refused"`. */
  readonly flags: readonly string[];
}

/**
 * What the header of a track is drawn with.
 *
 * @typeParam Track - The tracks.
 */
export interface TrackRendererProps<Track extends TimelineTrack = TimelineTrack> {
  readonly track: Track;
  /** How deep it is, 0 at the top. */
  readonly level: number;
  /** Whether it is open; `undefined` when it has nothing to open. */
  readonly open: boolean | undefined;
  readonly selected: boolean;
}

/** Names something. A method, as {@link Renderer}. */
type Reader<Subject> = { read(subject: Subject): string }["read"];

/** Draws something. A method, so that what draws one type fits where any is expected. */
type Renderer<Props> = { render(props: Props): ReactNode }["render"];

/**
 * Props of {@link TimelineView}.
 *
 * @typeParam Subject - The timeline's type.
 */
export interface TimelineViewProps<Subject = DrawnTimeline> {
  readonly timeline: Subject & DrawnTimeline;
  /** Name of the timeline, for assistive technologies. */
  readonly label: string;
  /** Draws items, by type; as a bar, or a diamond for a point, without one. */
  readonly itemRenderers?:
    | {
        readonly [Type in TimelineItemOf<Subject>["type"]]?: Renderer<
          ItemRendererProps<Extract<TimelineItemOf<Subject>, { readonly type: Type }>>
        >;
      }
    | undefined;
  /** Draws headers of tracks, by type; their label without one. */
  readonly trackRenderers?:
    | {
        readonly [Type in TimelineTrackOf<Subject>["type"]]?: Renderer<
          TrackRendererProps<Extract<TimelineTrackOf<Subject>, { readonly type: Type }>>
        >;
      }
    | undefined;
  /**
   * @param item - An item.
   * @returns Its name, for people and assistive technologies.
   */
  readonly getItemLabel?: Reader<TimelineItemOf<Subject>> | undefined;
  /**
   * @param track - A track.
   * @returns Its name.
   */
  readonly getTrackLabel?: Reader<TimelineTrackOf<Subject>> | undefined;
  /** Draws an overlay; a line or a region without it. */
  readonly renderOverlay?: Renderer<{ readonly view: ViewOverlay }> | undefined;
  /**
   * @param time - Time pressed on the axis.
   */
  readonly onAxisPress?: ((time: number) => void) | undefined;
  /** Width of the headers, in pixels; 220 by default. */
  readonly headerWidth?: number;
  /** Height of the axis, in pixels; 32 by default. */
  readonly axisHeight?: number;
  readonly className?: string;
}

/** Styles, with what the stylesheet reads. */
export type ViewStyle = CSSProperties & Readonly<Record<`--tl-${string}`, string>>;
