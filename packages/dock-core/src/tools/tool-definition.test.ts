import { describe, expect, test } from "bun:test";
import { createAction } from "@ptl/platform-core";

import { toolPlacements } from "../placements/tool-placement";
import { createTool } from "./tool-definition";
import { InvalidToolDefinitionError } from "./tool-errors";

describe("tool definitions", () => {
  test("preserves the exact six placements", () => {
    expect(toolPlacements).toEqual([
      "left-top",
      "left-bottom",
      "right-top",
      "right-bottom",
      "bottom-left",
      "bottom-right",
    ]);
  });

  test("normalizes placement, constraints, ordering, and local state", () => {
    const refresh = createAction({
      id: "subtitle.timeline.refresh",
      title: "Refresh",
      handler: () => undefined,
    });
    const tool = createTool({
      id: "subtitle.timeline",
      title: "Timeline",
      defaultPlacement: "bottom-left",
      allowedPlacements: ["bottom-left", "bottom-right"],
      toolbarOrder: 100,
      panelOrder: 200,
      constraints: {
        minWidth: 320,
        preferredWidth: 640,
        maxWidth: 1600,
        minHeight: 180,
        preferredHeight: 260,
        maxHeight: 600,
        movable: false,
      },
      headerActions: [refresh],
      createState: () => ({ zoom: 1 }),
    });

    expect(tool.allowedPlacements).toEqual(["bottom-left", "bottom-right"]);
    expect(tool.constraints).toEqual({
      minWidth: 320,
      preferredWidth: 640,
      maxWidth: 1600,
      minHeight: 180,
      preferredHeight: 260,
      maxHeight: 600,
      resizable: true,
      movable: false,
      hideable: true,
      toggleable: true,
    });
    expect(tool.createState()).toEqual({ zoom: 1 });
    expect(tool.headerActions).toEqual([refresh]);
    expect(Object.isFrozen(tool.headerActions)).toBe(true);
    expect(Object.isFrozen(tool)).toBe(true);
  });

  test("rejects defaults outside allowed placements and invalid ranges", () => {
    expect(() =>
      createTool({
        id: "invalid-placement",
        title: "Invalid",
        defaultPlacement: "left-top",
        allowedPlacements: ["right-top"],
      }),
    ).toThrow(InvalidToolDefinitionError);

    expect(() =>
      createTool({
        id: "invalid-size",
        title: "Invalid",
        defaultPlacement: "left-top",
        constraints: { minWidth: 400, preferredWidth: 300 },
      }),
    ).toThrow(InvalidToolDefinitionError);
  });
});
