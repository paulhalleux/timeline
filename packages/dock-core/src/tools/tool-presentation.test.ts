import { describe, expect, test } from "bun:test";

import { createTool } from "./tool-definition";
import { InvalidToolDefinitionError, ToolPlacementNotAllowedError } from "./tool-errors";
import { createDefaultToolPresentation, normalizeToolPresentation } from "./tool-presentation";
import { assertToolCanMoveTo } from "./tool-validation";

const tool = createTool({
  id: "timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  allowedPlacements: ["bottom-left", "bottom-right"],
  toolbarOrder: 10,
  panelOrder: 20,
});

describe("tool presentation", () => {
  test("creates a toggled-off toolbar-visible default", () => {
    expect(createDefaultToolPresentation(tool)).toEqual({
      placement: "bottom-left",
      toolbarVisible: true,
      panelVisible: false,
      toolbarOrder: 10,
      panelOrder: 20,
    });
  });

  test("normalizes hidden panels and stale persisted placement or order", () => {
    expect(
      normalizeToolPresentation(tool, {
        placement: "left-top",
        toolbarVisible: false,
        panelVisible: true,
        toolbarOrder: Number.NaN,
        panelOrder: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({
      placement: "bottom-left",
      toolbarVisible: false,
      panelVisible: false,
      toolbarOrder: 10,
      panelOrder: 20,
    });
  });

  test("validates movable and allowed placement constraints", () => {
    expect(() => assertToolCanMoveTo(tool, "bottom-right")).not.toThrow();
    expect(() => assertToolCanMoveTo(tool, "left-top")).toThrow(ToolPlacementNotAllowedError);

    const fixed = createTool({
      id: "fixed",
      title: "Fixed",
      defaultPlacement: "left-top",
      constraints: { movable: false },
    });
    expect(() => assertToolCanMoveTo(fixed, "right-top")).toThrow(InvalidToolDefinitionError);
  });
});
