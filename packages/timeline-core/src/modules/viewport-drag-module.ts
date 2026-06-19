import { createStore, type WritableStore } from "@ptl/store";

import { type TimelineApi } from "../timeline";
import { type TimelineModule } from "../timeline-module";

export type ViewportDragState = {
  isDragging: boolean;
};

export type ViewportDragApi = {
  getStore(): WritableStore<ViewportDragState>;
  isDragging(): boolean;
};

export class ViewportDragModule implements TimelineModule<ViewportDragApi> {
  static id = "ViewportDragModule";

  private readonly store: WritableStore<ViewportDragState>;
  private controller: AbortController | null = null;

  constructor() {
    this.store = createStore<ViewportDragState>({
      isDragging: false,
    });
  }

  // Static Methods

  /**
   * Gets the ViewportDragModule instance from the given TimelineApi.
   * @param timeline
   */
  static for(timeline: TimelineApi): ViewportDragModule {
    return timeline.getModule(this);
  }

  // Lifecycle Methods

  attach(timeline: TimelineApi): void {
    let prevConnected = false;
    timeline.getViewport().subscribe((state) => {
      if (this.controller) {
        this.controller.abort();
      }

      if (!state.connected || prevConnected === state.connected) {
        prevConnected = state.connected;
        return;
      }

      this.controller = new AbortController();
      const signal = this.controller.signal;
      this.connectEvents(timeline, signal);
    });
  }

  detach(): void {
    if (!this.controller) {
      return;
    }

    this.controller.abort();
    this.controller = null;
  }

  getStore(): WritableStore<ViewportDragState> {
    return this.store;
  }

  // API Methods

  /**
   * Checks if the viewport is currently being dragged.
   * @returns A boolean indicating if dragging is in progress.
   */
  isDragging(): boolean {
    return this.store.select((state) => state.isDragging);
  }

  // Private Methods

  private connectEvents(timeline: TimelineApi, signal: AbortSignal): void {
    const viewportElement = timeline.getViewport().getContainer();
    if (!viewportElement) {
      return;
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 1 || !(e.currentTarget instanceof HTMLElement)) {
        return;
      }

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      this.store.set({ isDragging: true });
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.store.get().isDragging) {
        return;
      }
      timeline.panByPx(-e.movementX);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.currentTarget instanceof HTMLElement) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      this.store.set({ isDragging: false });
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const zoomFactor = 1 - e.deltaY * 0.0001;
        const nonZeroZoom = Math.max(timeline.getZoomLevel(), 0.01);
        const bounds = viewportElement.getBoundingClientRect();
        const centerPx = Math.max(
          0,
          e.clientX - bounds.left - timeline.getViewport().getHeaderOffsetPx(),
        );
        timeline.setZoom(clamp(nonZeroZoom * zoomFactor, 0, 1), centerPx);
      } else if (e.deltaX !== 0) {
        e.preventDefault();
        timeline.panByPx(e.deltaX * -2);
      }
    };

    viewportElement.addEventListener("wheel", onWheel, {
      signal,
      passive: false,
    });

    viewportElement.addEventListener("pointerdown", onPointerDown, { signal });
    viewportElement.addEventListener("pointermove", onPointerMove, { signal });
    viewportElement.addEventListener("pointerup", onPointerUp, { signal });
  }
}

const clamp = (value: number, min: number, max: number) => {
  return Math.min(Math.max(value, min), max);
};
