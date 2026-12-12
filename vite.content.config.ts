import { defineConfig } from "vite";
export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: "chrome120",
    lib: {
      entry: "src/content/index.ts",
      name: "SuiyiTranslate",
      formats: ["iife"],
      fileName: () => "content.js",
    },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
