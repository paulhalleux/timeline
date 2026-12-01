import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** The packages are taken from their sources, so that the example always runs the current code. */
export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: ["@timeline/source", "module", "browser", "development|production"],
    dedupe: ["react", "react-dom", "@tanstack/store"],
  },
});
