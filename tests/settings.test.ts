import { describe, it, expect, vi } from "vitest";
import { SettingsStore, normalizeSettings } from "../src/storage/settings";
import { QueryCache } from "../src/storage/cache";
import { memoryStore } from "./helpers";
describe("Settings persistence", () => {
  it("restores a non-default speed after recreating the store", async () => {
    const disk = memoryStore();
    const first = new SettingsStore(disk);
    await first.patch({ speechRate: 1.25 });
    const restarted = new SettingsStore(disk);
    expect((await restarted.get()).speechRate).toBe(1.25);
  });
  it("serializes concurrent patches without dropping the other setting", async () => {
    const store = new SettingsStore(memoryStore());
    await Promise.all([
      store.patch({ speechRate: 1.5 }),
      store.patch({ theme: "dark" }),
    ]);
    expect(await store.get()).toMatchObject({ speechRate: 1.5, theme: "dark" });
  });
  it("does not pretend a failed write succeeded, and can recover afterwards", async () => {
    const disk = memoryStore();
    const set = vi.spyOn(disk, "set").mockRejectedValueOnce(new Error("disk"));
    const store = new SettingsStore(disk);
    await expect(store.patch({ speechRate: 1.25 })).rejects.toThrow("disk");
    expect((await store.get()).speechRate).toBe(0.75);
    await store.patch({ speechRate: 1 });
    expect((await store.get()).speechRate).toBe(1);
    expect(set).toHaveBeenCalledTimes(2);
  });
  it("uses safe defaults for corrupt persisted settings", () => {
    expect(
      normalizeSettings({
        speechRate: 99,
        theme: "eval",
        enabledOrigins: ["javascript:evil", "https://example.com"],
      }),
    ).toMatchObject({
      speechRate: 0.75,
      theme: "system",
    });
    expect(
      normalizeSettings({
        speechRate: 1.25,
        enabledOrigins: ["https://legacy.example"],
      }),
    ).toEqual({
      schemaVersion: 1,
      speechRate: 1.25,
      theme: "system",
      speechSource: "google",
    });
  });
});
describe("Optional session cache", () => {
  it("survives worker reconstruction but expires by TTL", async () => {
    const disk = memoryStore();
    let time = 10;
    const first = new QueryCache(disk, () => time);
    await first.set("word", "value", 100);
    const restarted = new QueryCache(disk, () => time);
    expect(await restarted.get("word")).toBe("value");
    time = 111;
    expect(await restarted.get("word")).toBeUndefined();
  });
  it("preserves concurrent writes and evicts least recently touched", async () => {
    const disk = memoryStore();
    let time = 1;
    const cache = new QueryCache(disk, () => time++, 2);
    await Promise.all([cache.set("a", 1, 100), cache.set("b", 2, 100)]);
    await cache.get("a");
    await cache.set("c", 3, 100);
    expect(await cache.get("a")).toBe(1);
    expect(await cache.get("b")).toBeUndefined();
  });
  it("tolerates quota failure without failing the query", async () => {
    const disk = memoryStore();
    vi.spyOn(disk, "set").mockRejectedValue(new Error("quota"));
    const cache = new QueryCache(disk);
    await expect(cache.set("a", 1, 100)).resolves.toBeUndefined();
  });
  it("clears query results without clearing settings", async () => {
    const disk = memoryStore();
    disk.data.settings = { speechRate: 1.25 };
    const cache = new QueryCache(disk);
    await cache.set("a", 1, 100);
    await cache.clear();
    expect(await cache.get("a")).toBeUndefined();
    expect(disk.data.settings).toEqual({ speechRate: 1.25 });
  });
});

it("migrates to Google speech without losing speed, and remembers the chosen speech source", async () => {
  const disk = memoryStore();
  const store = new SettingsStore(disk);
  await store.patch({ speechSource: "local", speechRate: 1.25 });
  expect(await new SettingsStore(disk).get()).toMatchObject({
    speechRate: 1.25,
    speechSource: "local",
  });
  expect(normalizeSettings({ speechRate: 1.25, theme: "dark" })).toMatchObject({
    speechRate: 1.25,
    theme: "dark",
    speechSource: "google",
  });
});
