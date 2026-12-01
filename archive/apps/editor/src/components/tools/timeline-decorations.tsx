import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { useTimelineStore } from "@ptl/timeline-react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@ptl/ui";

import {
  timelinePlugin,
  type EditorTimelineMarker,
  type EditorTimelineState,
} from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime } from "@/platform/subtitle-time";

const TimelineMarker = ({ marker }: { readonly marker: EditorTimelineMarker }) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const left = useTimelineStore((timeline) =>
    timeline.unitToPx(marker.position - timeline.getBounds().start),
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <button
            type="button"
            aria-label={`${marker.label} at ${Math.round(marker.position)} milliseconds`}
            className="pointer-events-auto absolute inset-y-0 z-20 w-px bg-amber-500"
            style={{ left }}
            onClick={(event) => {
              if (event.button !== 0) return;
              void platform.actions.execute(subtitle.actions.setPlayhead, {
                position: millisecondsToSubtitleTime(marker.position),
              });
            }}
          >
            <span className="absolute -left-1 top-0 size-0 border-x-4 border-t-6 border-x-transparent border-t-amber-500" />
          </button>
        }
      />
      <ContextMenuContent>
        <ContextMenuItem
          onClick={() =>
            void platform.actions.execute(timelineFeature.actions.removeMarker, {
              markerId: marker.id,
            })
          }
        >
          Remove marker
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

/** Visible loop range and marker overlays for the timeline viewport. */
export const TimelineDecorations = ({ state }: { readonly state: EditorTimelineState }) => {
  const platform = usePlatform();
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const region = state.loopMode === "region" ? state.loopRegion : undefined;
  const regionLeft = useTimelineStore((timeline) =>
    region ? timeline.unitToPx(region.start - timeline.getBounds().start) : 0,
  );
  const regionWidth = useTimelineStore((timeline) =>
    region ? timeline.unitToPx(region.end - region.start) : 0,
  );

  return (
    <>
      {region ? (
        <ContextMenu>
          <ContextMenuTrigger
            render={
              <div
                className="pointer-events-auto absolute inset-y-0 z-0 border-x border-sky-500/70 bg-sky-500/10"
                style={{ left: regionLeft, width: regionWidth }}
              />
            }
          />
          <ContextMenuContent>
            <ContextMenuItem
              onClick={() => void platform.actions.execute(timelineFeature.actions.clearLoopRegion)}
            >
              Remove loop region
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      ) : null}
      {state.markers.map((marker) => (
        <TimelineMarker key={marker.id} marker={marker} />
      ))}
    </>
  );
};
