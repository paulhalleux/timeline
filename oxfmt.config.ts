import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 100,
  ignorePatterns: [
    "archive/**",
    "docs/implementation-plan.md",
    "**/dist/**",
    "**/node_modules/**",
    "**/coverage/**",
    "pnpm-lock.yaml",
  ],
  sortImports: {
    groups: [
      "builtin",
      "react",
      "external",
      "framework",
      ["internal", "subpath"],
      ["parent", "sibling", "index"],
      "style",
      "unknown",
    ],
    customGroups: [
      { groupName: "react", elementNamePattern: ["react", "react-dom", "react-dom/**"] },
      { groupName: "framework", elementNamePattern: ["@timeline/**"] },
    ],
  },
});
