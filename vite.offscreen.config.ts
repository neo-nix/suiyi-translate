import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  root: "src/offscreen",
  base: "./",
  publicDir: false,
  build: {
    outDir: resolve("dist/offscreen"),
    emptyOutDir: false,
    target: "chrome120",
  },
});
