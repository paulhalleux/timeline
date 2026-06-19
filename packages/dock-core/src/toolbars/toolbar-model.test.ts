import { describe, expect, test } from "bun:test";

import { createTool } from "../tools/tool-definition";
import {
  resolveToolbarItems,
  toolbarSideForPlacement,
  type ToolPresentationEntry,
} from "./toolbar-model";

const createEntry = (
  id: string,
  placement: "left-top" | "bottom-left" | "right-bottom",
  toolbarVisible: boolean,
  toolbarOrder: number,
): ToolPresentationEntry => ({
  definition: createTool({
    id,
    title: id,
    defaultPlacement: placement,
  }),
  presentation: {
    placement,
    toolbarVisible,
    panelVisible: toolbarVisible,
    toolbarOrder,
    panelOrder: toolbarOrder,
  },
});

describe("toolbar model", () => {
  test("maps all placement groups to an explicit side", () => {
    expect(toolbarSideForPlacement("left-top")).toBe("left");
    expect(toolbarSideForPlacement("left-bottom")).toBe("left");
    expect(toolbarSideForPlacement("bottom-left")).toBe("left");
    expect(toolbarSideForPlacement("right-top")).toBe("right");
    expect(toolbarSideForPlacement("right-bottom")).toBe("right");
    expect(toolbarSideForPlacement("bottom-right")).toBe("right");
  });

  test("derives ordered buttons and one non-tool hidden marker", () => {
    const items = resolveToolbarItems("left", [
      createEntry("second", "bottom-left", true, 20),
      createEntry("hidden-b", "left-top", false, 40),
      createEntry("first", "left-top", true, 10),
      createEntry("hidden-a", "bottom-left", false, 30),
      createEntry("right", "right-bottom", true, 0),
    ]);

    expect(items).toEqual([
      {
        type: "tool",
        toolId: "first",
        title: "first",
        placement: "left-top",
        toggled: true,
        active: false,
        order: 10,
      },
      {
        type: "tool",
        toolId: "second",
        title: "second",
        placement: "bottom-left",
        toggled: true,
        active: false,
        order: 20,
      },
      {
        type: "hidden-tools",
        side: "left",
        hiddenToolIds: ["hidden-a", "hidden-b"],
      },
    ]);
  });
});
