import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  root: "src/options",
  base: "./",
  publicDir: false,
  build: {
    outDir: resolve("dist/options"),
    emptyOutDir: false,
    target: "chrome120",
  },
});
