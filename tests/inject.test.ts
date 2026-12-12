import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { migrateSiteScripts, injectOpenPages } from "../src/background/inject";
afterEach(() => vi.unstubAllGlobals());
describe("Automatic page activation", () => {
  it("declares automatic injection on all normal websites with no optional site list", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));
    expect(manifest.content_scripts[0]).toMatchObject({
      matches: ["http://*/*", "https://*/*"],
      js: ["content.js"],
      all_frames: false,
    });
    expect(manifest.optional_host_permissions).toBeUndefined();
    const options = readFileSync("src/options/index.html", "utf8");
    expect(options).not.toContain("在阅读的网站自动启用");
    expect(options).not.toContain('id="enable"');
  });
  it("removes legacy per-site registrations on upgrade", async () => {
    const unregister = vi.fn(async () => {});
    vi.stubGlobal("chrome", {
      scripting: {
        getRegisteredContentScripts: async () => [
          { id: "margin-site-old" },
          { id: "unrelated" },
        ],
        unregisterContentScripts: unregister,
      },
    });
    await migrateSiteScripts();
    expect(unregister).toHaveBeenCalledWith({ ids: ["margin-site-old"] });
  });
  it("activates existing normal tabs and tolerates one restricted page", async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("Restricted"));
    vi.stubGlobal("chrome", {
      tabs: { query: async () => [{ id: 1 }, { id: 2 }, {}] },
      scripting: { executeScript: execute },
    });
    await expect(injectOpenPages()).resolves.toBeUndefined();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledWith({
      target: { tabId: 1, frameIds: [0] },
      files: ["content.js"],
    });
  });
});
