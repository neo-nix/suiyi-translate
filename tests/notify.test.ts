import { afterEach, describe, it, expect, vi } from "vitest";
import { notifyPages } from "../src/background/notify";
afterEach(() => vi.unstubAllGlobals());
describe("Content notifications", () => {
  it("notifies existing scripts even after tab URLs become hidden on permission removal", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", {
      tabs: { query: async () => [{ id: 1 }, { id: 2 }], sendMessage: send },
    });
    await notifyPages({
      type: "DISPOSE_MARGIN",
      origins: ["https://example.com/*"],
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith(
      1,
      { type: "DISPOSE_MARGIN", origins: ["https://example.com/*"] },
      { frameId: 0 },
    );
  });
  it("ignores closed tabs and tabs without our content script", async () => {
    const send = vi.fn().mockRejectedValue(new Error("No receiving end"));
    vi.stubGlobal("chrome", {
      tabs: { query: async () => [{ id: 1 }, {}], sendMessage: send },
    });
    await expect(
      notifyPages({ type: "MARGIN_SETTINGS_CHANGED" }),
    ).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
