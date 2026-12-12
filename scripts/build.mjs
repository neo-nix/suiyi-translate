import { build } from "vite";
import { cp, mkdir, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const configFile of [
  "vite.content.config.ts",
  "vite.background.config.ts",
  "vite.options.config.ts",
  "vite.offscreen.config.ts",
])
  await build({ configFile });
await cp("public", "dist", { recursive: true });
console.log("Extension ready: dist/");
