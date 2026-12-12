import type { Store } from "./settings";
import { isRecord } from "../shared/types";
interface CacheItem {
  key: string;
  value: unknown;
  expires: number;
  touched: number;
}
export class QueryCache {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(
    private storage: Store,
    private now = Date.now,
    private max = 200,
    private byteLimit = 2 * 1024 * 1024,
  ) {}
  private async items(): Promise<CacheItem[]> {
    const raw = (await this.storage.get("cache")).cache;
    return Array.isArray(raw)
      ? raw.filter(
          (i): i is CacheItem =>
            isRecord(i) &&
            typeof i.key === "string" &&
            typeof i.expires === "number" &&
            i.expires > this.now() &&
            typeof i.touched === "number",
        )
      : [];
  }
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.catch(() => {}).then(fn);
    this.queue = task;
    return task;
  }
  async get<T>(key: string): Promise<T | undefined> {
    return this.run(async () => {
      try {
        const items = await this.items();
        const item = items.find((x) => x.key === key);
        if (item) {
          item.touched = this.now();
          await this.storage.set({ cache: items });
        }
        return item?.value as T | undefined;
      } catch {
        return undefined;
      }
    });
  }
  async set(key: string, value: unknown, ttl: number): Promise<void> {
    return this.run(async () => {
      try {
        const items = (await this.items()).filter((i) => i.key !== key);
        items.push({
          key,
          value,
          expires: this.now() + ttl,
          touched: this.now(),
        });
        items.sort((a, b) => b.touched - a.touched);
        while (
          items.length > this.max ||
          (items.length &&
            new TextEncoder().encode(JSON.stringify(items)).length >
              this.byteLimit)
        )
          items.pop();
        await this.storage.set({ cache: items });
      } catch {
        /* Cache is optional; quota failure must not fail a query. */
      }
    });
  }
  clear() {
    return this.run(async () => {
      await this.storage.set({ cache: [] });
    });
  }
}
