import { defineConfig, type DummyRuleMap } from "oxlint";

/**
 * Import boundaries of `@timeline/core`. The kernel builds on the time utilities; built-in features
 * build on both, and integrations on features. Nothing knows a framework or an environment.
 */
const noFramework = {
  // Anything but a relative import, TanStack Store and the Standard Schema types; the engine has no
  // lookahead.
  regex: "^([^.@]|@[^st]|@s[^t]|@t[^a]|@ti|@timeline)",
  message: "The core depends on @tanstack/store and @standard-schema/spec alone.",
};

/**
 * Built-in features use the kernel through its index, which is public as a whole: what they can do, a
 * feature of another package can do.
 */
const kernelEntryOnly = {
  group: ["**/core/**", "!**/core/index.ts", "**/time/**", "!**/time/index.ts"],
  message:
    "Import the kernel through core/index.ts, and the time utilities through time/index.ts. What is missing there is missing from the public API.",
};

const kernelRestrict: DummyRuleMap = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        noFramework,
        {
          regex: "^(\\.\\./)+(features|integrations|presets)",
          message: "The kernel knows how features contribute, never which features there are.",
        },
      ],
    },
  ],
};

const featuresRestrict: DummyRuleMap = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        noFramework,
        kernelEntryOnly,
        {
          regex: "^(\\.\\./)+(integrations|presets)",
          message: "Features know the features they depend on, never what combines them.",
        },
      ],
    },
  ],
};

const integrationsRestrict: DummyRuleMap = {
  "no-restricted-imports": ["error", { patterns: [noFramework, kernelEntryOnly] }],
};

/** The packages are imported as any application imports them: by their entry points. */
const packageEntriesOnly = [
  {
    group: ["@timeline/core/**", "!@timeline/core/kernel", "@timeline/react/**"],
    message: "Import packages through their public entry points, never their internals.",
  },
  {
    regex: "(^|/)(timeline-core|react-timeline|timeline-ui)/(src|dist)(/|$)",
    message: "Import packages by their name, never by a relative path.",
  },
];

export default defineConfig({
  plugins: ["typescript", "unicorn", "oxc", "import", "react"],
  categories: { correctness: "error", suspicious: "warn" },
  ignorePatterns: [
    "**/dist/**",
    "**/node_modules/**",
    "**/coverage/**",
    // Copies of the built-in features, made by the example's script.
    "examples/custom-features/externalized/**",
    // The previous implementation.
    "archive/**",
  ],
  rules: {
    // JSX compiles with the automatic runtime, which imports what it needs.
    "react/react-in-jsx-scope": "off",
    // TypeScript's noImplicitReturns checks this, and knows when a switch is exhaustive.
    "typescript/consistent-return": "off",
    "no-nested-ternary": "error",
    curly: ["error", "multi-line"],
    "typescript/switch-exhaustiveness-check": [
      "error",
      { considerDefaultExhaustiveForUnions: true },
    ],
    // Nothing is typed `any`, and no value of that type is passed on.
    "typescript/no-explicit-any": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    // Types are never asserted: code narrows with checks, and tests mark the invalid input they give
    // with `@ts-expect-error`. `pnpm lint:suppressions` refuses the comments that would switch these
    // off.
    "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
    "typescript/no-non-null-assertion": "error",
    "typescript/no-unnecessary-type-parameters": "error",
    "typescript/ban-ts-comment": [
      "error",
      { "ts-expect-error": "allow-with-description", "ts-ignore": true, "ts-nocheck": true },
    ],
  },
  overrides: [
    {
      // Matchers such as `expect.objectContaining` are typed `any`.
      files: ["**/test/**"],
      rules: { "typescript/no-unsafe-assignment": "off" },
    },
    {
      // Tests read as a specification.
      files: ["packages/*/test/**", "examples/*/test/**"],
      plugins: ["vitest"],
      rules: {
        // What sets up the tests of a suite is written in it.
        "unicorn/consistent-function-scoping": "off",
        "vitest/consistent-test-it": ["error", { fn: "it", withinDescribe: "it" }],
        "vitest/no-identical-title": "error",
        "vitest/valid-describe-callback": "error",
        "vitest/valid-expect": ["error", { maxArgs: 2 }],
        "vitest/require-mock-type-parameters": "off",
        "vitest/require-top-level-describe": "error",
        "vitest/max-nested-describe": ["error", { max: 3 }],
        "vitest/valid-title": "error",
        "vitest/no-conditional-expect": "error",
        "vitest/expect-expect": [
          "error",
          { assertFunctionNames: ["expect", "expectTypeOf", "assertType", "expect*"] },
        ],
      },
    },
    {
      // Type tests assert with `@ts-expect-error` as much as with calls.
      files: ["packages/*/test/**/*.test-d.ts"],
      plugins: ["vitest"],
      rules: { "vitest/expect-expect": "off", "typescript/no-unsafe-call": "off" },
    },
    {
      files: ["packages/*/src/**"],
      rules: {
        // Modules never import each other at run time. Type-only cycles are erased and allowed.
        "import/no-cycle": ["error", { ignoreTypes: true }],
        // Names are imported from the file defining them, and entry points list their exports.
        "import/no-namespace": ["error", { ignore: ["react"] }],
        "oxc/no-barrel-file": ["error", { threshold: 0 }],
      },
    },
    {
      // This entry point publishes the whole of the kernel.
      files: ["packages/timeline-core/src/index.ts"],
      rules: { "oxc/no-barrel-file": "off" },
    },
    {
      files: ["packages/timeline-core/src/core/**", "packages/timeline-core/src/time/**"],
      rules: kernelRestrict,
    },
    { files: ["packages/timeline-core/src/features/**"], rules: featuresRestrict },
    {
      files: ["packages/timeline-core/src/integrations/**", "packages/timeline-core/src/*.ts"],
      rules: integrationsRestrict,
    },
    {
      files: ["packages/react-timeline/src/**", "packages/timeline-ui/src/**", "examples/**"],
      rules: { "no-restricted-imports": ["error", { patterns: packageEntriesOnly }] },
    },
    {
      // Stylesheets are imported for their side effect.
      files: ["examples/**", "packages/timeline-ui/src/**"],
      rules: { "import/no-unassigned-import": ["warn", { allow: ["**/*.css"] }] },
    },
  ],
});
