import { describe, expect, test } from "bun:test";

import { createTool } from "../tools/tool-definition";
import { resolveToolContextMenu } from "./tool-context-menu";

describe("tool context menu", () => {
  test("derives shared commands and constraint-aware placement states", () => {
    const tool = createTool({
      id: "timeline",
      title: "Timeline",
      defaultPlacement: "bottom-left",
      allowedPlacements: ["bottom-left", "bottom-right"],
      constraints: { hideable: false },
    });
    const menu = resolveToolContextMenu(tool, {
      toolId: tool.id,
      placement: "bottom-left",
      toolbarVisible: true,
      panelVisible: true,
      active: true,
      focused: false,
      toolbarOrder: 0,
      panelOrder: 0,
      state: undefined,
    });
    const move = menu[0]!;

    expect(move.type).toBe("submenu");
    if (move.type !== "submenu") throw new Error("Expected move submenu");
    expect(move.items).toHaveLength(6);
    expect(move.items.find((item) => item.id.endsWith("bottom-left"))).toMatchObject({
      enabled: true,
      checked: true,
    });
    expect(move.items.find((item) => item.id.endsWith("left-top"))).toMatchObject({
      enabled: false,
      checked: false,
    });
    expect(menu[1]).toMatchObject({
      id: "timeline.toggle",
      enabled: true,
      checked: true,
      command: { type: "toggle-tool", tool },
    });
    expect(menu[2]).toMatchObject({
      id: "timeline.hide",
      enabled: false,
      command: { type: "hide-tool", tool },
    });
  });
});
