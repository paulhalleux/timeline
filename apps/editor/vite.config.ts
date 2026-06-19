import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: [
      {
        find: /^@ptl\/timeline-react$/,
        replacement: path.resolve(__dirname, "../../packages/timeline-react/src/index.ts"),
      },
      {
        find: /^@subtitle\/editor-core$/,
        replacement: path.resolve(__dirname, "../../packages/subtitle-editor-core/src/index.ts"),
      },
      {
        find: /^@subtitle\/platform$/,
        replacement: path.resolve(__dirname, "../../packages/subtitle-platform/src/index.ts"),
      },
      {
        find: /^@subtitle\/core$/,
        replacement: path.resolve(__dirname, "../../packages/subtitle-core/src/index.ts"),
      },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
    dedupe: ["react", "react-dom"],
  },
});
