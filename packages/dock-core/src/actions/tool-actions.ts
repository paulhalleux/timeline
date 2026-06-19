import type { ActionDefinition } from "@ptl/platform-core";

import type { ToolPlacement } from "../placements/tool-placement";

/** Typed standard actions generated for every contributed tool. */
export interface ToolActions {
  readonly show: ActionDefinition<void, void>;
  readonly toggle: ActionDefinition<void, void>;
  readonly hide: ActionDefinition<void, void>;
  readonly restore: ActionDefinition<void, void>;
  readonly focus: ActionDefinition<void, void>;
  readonly move: ActionDefinition<
    {
      readonly placement: ToolPlacement;
      readonly index?: number;
      readonly showPanel?: boolean;
    },
    void
  >;
}
