import { beforeAll, describe, it, expect, vi } from "vitest";
import { memoryStore } from "./helpers";
let route: (typeof import("../src/background/router"))["route"];
const extension = "test-extension";
beforeAll(async () => {
  vi.stubGlobal("chrome", {
    storage: { local: memoryStore(), session: memoryStore() },
    runtime: {
      id: extension,
      getURL: (p: string) => `chrome-extension://${extension}/${p}`,
    },
    tabs: { create: vi.fn().mockResolvedValue({}) },
  });
  route = (await import("../src/background/router")).route;
});
const msg = (type: string, payload: Record<string, unknown> = {}) => ({
  version: 1,
  requestId: crypto.randomUUID(),
  panelSessionId: "test",
  type,
  payload,
});
describe("Real extension message routing", () => {
  it("allows the settings document even when Chrome includes sender.tab", async () => {
    const result = await route(msg("GET_SETTINGS"), {
      id: extension,
      url: `chrome-extension://${extension}/options/index.html`,
      tab: { id: 9 } as chrome.tabs.Tab,
      frameId: 0,
    });
    expect(result.ok).toBe(true);
  });
  it("allows a top-level website to read and save a valid speed", async () => {
    const sender = {
      id: extension,
      url: "https://example.com/article",
      tab: { id: 8 } as chrome.tabs.Tab,
      frameId: 0,
    };
    await route(msg("PATCH_SETTINGS", { speechRate: 1.25 }), sender);
    const result = await route(msg("GET_SETTINGS"), sender);
    expect(result).toMatchObject({ ok: true, data: { speechRate: 1.25 } });
  });
  it("denies outside extension IDs and arbitrary extension pages", async () => {
    expect(
      (
        await route(msg("GET_SETTINGS"), {
          id: "other",
          url: "https://example.com",
          tab: { id: 8 } as chrome.tabs.Tab,
          frameId: 0,
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await route(msg("GET_SETTINGS"), {
          id: extension,
          url: `chrome-extension://${extension}/untrusted.html`,
        })
      ).ok,
    ).toBe(false);
  });
  it("refuses credential and billing fields in settings", async () => {
    expect(
      await route(msg("PATCH_SETTINGS", { apiKey: "paid" }), {
        id: extension,
        url: `chrome-extension://${extension}/options/index.html`,
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } });
  });
});
