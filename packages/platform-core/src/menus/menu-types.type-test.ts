import { createAction } from "../actions/action-definition";
import { createActionMenuItem, createMenuRoot } from "./menu-definition";

const menu = createMenuRoot({ id: "menu", title: "Menu" });
const exportAction = createAction<{ exporterId: string }, void>({
  id: "export",
  title: "Export",
  handler() {},
});

/** Compile-only assertions for action-bound menu input. */
export const assertMenuTypes = (): void => {
  createActionMenuItem({
    id: "valid",
    menu,
    action: exportAction,
    input: { exporterId: "srt" },
  });

  createActionMenuItem({
    id: "invalid",
    menu,
    action: exportAction,
    // @ts-expect-error Export input requires exporterId.
    input: {},
  });
};
