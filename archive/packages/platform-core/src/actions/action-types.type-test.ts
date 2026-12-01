import { createAction } from "./action-definition";
import type { ActionService } from "./action-types";

const parse = createAction<string, number>({
  id: "parse",
  title: "Parse",
  handler({ input }) {
    return Number(input);
  },
});

const save = createAction({
  id: "save",
  title: "Save",
  handler() {},
});

/** Compile-only assertions for action input and result inference. */
export const assertActionTypes = async (actions: ActionService): Promise<void> => {
  const parsed: number = await actions.execute(parse, "42");
  await actions.execute(save);
  void parsed;

  // @ts-expect-error Parse requires string input.
  await actions.execute(parse, 42);
  // @ts-expect-error Parse input cannot be omitted.
  await actions.execute(parse);
};
