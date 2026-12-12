import { afterEach, describe, it, expect, vi } from "vitest";
import { RequestManager } from "../src/background/request-manager";
import { deferred } from "./helpers";
afterEach(() => vi.useRealTimers());
describe("Request queue", () => {
  it("limits concurrency, cancels pending tasks, and lets unrelated requests finish", async () => {
    const queue = new RequestManager(1);
    const a = deferred<string>();
    const runB = vi.fn();
    const first = queue.submit("a", "dict", () => a.promise);
    const second = queue.submit("b", "dict", runB);
    const observed = expect(second).rejects.toMatchObject({
      code: "CANCELLED",
    });
    expect(queue.cancel("b")).toBe(true);
    a.resolve("done");
    expect(await first).toBe("done");
    await observed;
    expect(runB).not.toHaveBeenCalled();
  });
  it("times out a provider and releases the next request", async () => {
    vi.useFakeTimers();
    const queue = new RequestManager(1);
    const hanging = queue.submit("a", "dict", () => new Promise(() => {}));
    const observed = expect(hanging).rejects.toMatchObject({ code: "TIMEOUT" });
    const next = queue.submit("b", "dict", async () => 42);
    await vi.advanceTimersByTimeAsync(10001);
    await observed;
    expect(await next).toBe(42);
  });
  it("rejects a full queue without starting more network work", async () => {
    const queue = new RequestManager(1, 1);
    const a = deferred<number>();
    const first = queue.submit("a", "dict", () => a.promise);
    const second = queue.submit("b", "dict", async () => 2);
    await expect(
      queue.submit("c", "dict", async () => 3),
    ).rejects.toMatchObject({ code: "BUSY" });
    a.resolve(1);
    expect(await first).toBe(1);
    expect(await second).toBe(2);
  });
});
