import type { ReadonlyStore } from "@ptl/store";

import type { DockFocusTarget } from "../layout/dock-layout-types";

/** Adapter-facing request to focus a rendered Dock target. */
export interface DockFocusRequest {
  readonly id: string;
  readonly target: DockFocusTarget;
}

/** Framework-neutral focus bridge implemented by the rendering adapter. */
export interface DockFocusAdapter {
  readonly request: ReadonlyStore<DockFocusRequest | undefined>;
  readonly recentFocusTargets: ReadonlyStore<readonly DockFocusTarget[]>;
  resolveFocusRequest(requestId: string, result: { readonly success: boolean }): void;
  reportFocus(target: DockFocusTarget): void;
  reportBlur(target: DockFocusTarget): void;
}
