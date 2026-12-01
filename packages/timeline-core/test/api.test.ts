import { describe, expect, it } from "vitest";

import * as kernel from "../src/core/index.ts";
import * as core from "../src/index.ts";

// What is published is what others depend on: a change of it is made knowingly, with `vitest -u`.
describe("the package", () => {
  it("publishes these", () => {
    const inKernel = new Set(Object.keys(kernel));

    expect({
      kernel: [...inKernel].toSorted(),
      core: Object.keys(core)
        .filter((name) => !inKernel.has(name))
        .toSorted(),
    }).toMatchSnapshot();
  });
});
