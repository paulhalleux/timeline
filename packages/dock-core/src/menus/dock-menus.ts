import { createMenu, createMenuRoot } from "@ptl/platform-core";

/** Top-level View menu owned by Dock. */
export const viewMenu = createMenuRoot({
  id: "view",
  title: "View",
  order: 200,
});

/** Automatically generated toggle menu for all contributed tools. */
export const panelsMenu = createMenu({
  id: "view.panels",
  title: "Panels",
});

/** Restore-and-show menu for hidden tools assigned to the left toolbar. */
export const hiddenLeftToolsMenu = createMenu({
  id: "dock.hidden-tools.left",
  title: "Hidden Panels",
});

/** Restore-and-show menu for hidden tools assigned to the right toolbar. */
export const hiddenRightToolsMenu = createMenu({
  id: "dock.hidden-tools.right",
  title: "Hidden Panels",
});
