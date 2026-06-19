import { describe, expect, test } from "bun:test";

import { createTool } from "../tools/tool-definition";
import type { ToolRuntimeState } from "../tools/tool-runtime-types";
import { createEmptyToolPlacements } from "./create-empty-layout";
import type { DockLayoutState } from "./dock-layout-types";
import {
  DockLayoutValidationError,
  normalizeDockLayout,
  validateDockLayout,
} from "./dock-layout-validation";

const timeline = createTool({
  id: "timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  allowedPlacements: ["bottom-left", "bottom-right"],
  constraints: { minHeight: 180, maxHeight: 500 },
});

const state: ToolRuntimeState = {
  toolId: "timeline",
  placement: "bottom-left",
  toolbarVisible: true,
  panelVisible: true,
  active: true,
  focused: false,
  toolbarOrder: 0,
  panelOrder: 0,
  state: undefined,
};

describe("dock layout validation", () => {
  test("accepts a complete fixed layout with separate workspace state", () => {
    const placements = createEmptyToolPlacements();
    placements["bottom-left"] = {
      ...placements["bottom-left"],
      toolIds: ["timeline"],
      activeToolId: "timeline",
      size: 240,
    };
    const layout: DockLayoutState = {
      tools: placements,
      dimensions: {
        leftWidth: 320,
        rightWidth: 320,
        bottomHeight: 240,
        bottomSplit: 0.5,
      },
      workspace: { instanceIds: [], activeInstanceId: undefined },
      revision: 1,
    };

    expect(() => validateDockLayout(layout, [{ definition: timeline, state }], [])).not.toThrow();
  });

  test("reports duplicates and recovers placement, active state, and size", () => {
    const placements = createEmptyToolPlacements();
    placements["left-top"] = {
      ...placements["left-top"],
      toolIds: ["timeline"],
      activeToolId: "missing",
      size: -10,
    };
    placements["bottom-left"] = {
      ...placements["bottom-left"],
      toolIds: ["timeline"],
      size: 2_000,
    };
    const layout: DockLayoutState = {
      tools: placements,
      dimensions: {
        leftWidth: 320,
        rightWidth: 320,
        bottomHeight: 240,
        bottomSplit: 0.5,
      },
      workspace: { instanceIds: ["missing"], activeInstanceId: "missing" },
      focused: { type: "tool", toolId: "missing" },
      revision: -1,
    };

    expect(() => validateDockLayout(layout, [{ definition: timeline, state }], [])).toThrow(
      DockLayoutValidationError,
    );

    const normalized = normalizeDockLayout(layout, [{ definition: timeline, state }], []);
    expect(normalized.tools["left-top"].toolIds).toEqual([]);
    expect(normalized.tools["bottom-left"]).toMatchObject({
      toolIds: ["timeline"],
      activeToolId: "timeline",
      size: 500,
    });
    expect(normalized.workspace).toEqual({
      instanceIds: [],
      activeInstanceId: undefined,
    });
    expect(normalized.focused).toBeUndefined();
    expect(normalized.revision).toBe(0);
  });
});
