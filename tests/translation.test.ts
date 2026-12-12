import { afterEach, describe, it, expect, vi } from "vitest";
import {
  parseMemoryTranslation,
  translationChunks,
  translateMemory,
} from "../src/providers/mymemory";
import { translate } from "../src/providers/translation";
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const memory = (text = "此外，地图能帮助我们找到方向。") => ({
  responseStatus: 200,
  quotaFinished: false,
  responseData: { translatedText: text },
});
afterEach(() => vi.unstubAllGlobals());
describe("Free sentence fallback", () => {
  it("bounds the Google attempt so fallback can complete", async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi
        .fn()
        .mockImplementationOnce(
          (_url, options) =>
            new Promise((_resolve, reject) =>
              options.signal.addEventListener("abort", () =>
                reject(new DOMException("Aborted", "AbortError")),
              ),
            ),
        )
        .mockResolvedValueOnce(json(memory()));
      vi.stubGlobal("fetch", fetcher);
      const pending = translate("Hello", new AbortController().signal);
      await vi.advanceTimersByTimeAsync(3000);
      expect((await pending).provider).toBe("mymemory");
    } finally {
      vi.useRealTimers();
    }
  });

  it("retains Google results when available", async () => {
    const fetcher = vi.fn().mockResolvedValue(json([[["你好", "Hello"]]]));
    vi.stubGlobal("fetch", fetcher);
    expect(
      (await translate("Hello", new AbortController().signal)).provider,
    ).toBe("google-web");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("uses the independent anonymous free service after Google fails", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(json(memory()));
    vi.stubGlobal("fetch", fetcher);
    expect(
      await translate(
        "In addition, maps help us find our way.",
        new AbortController().signal,
      ),
    ).toMatchObject({
      provider: "mymemory",
      translatedText: "此外，地图能帮助我们找到方向。",
    });
    const url = fetcher.mock.calls[1][0] as URL;
    expect(url.origin).toBe("https://api.mymemory.translated.net");
    expect([...url.searchParams.keys()]).toEqual(["q", "langpair"]);
  });
  it("does not send text to fallback when the request was cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi
      .fn()
      .mockRejectedValue(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", fetcher);
    await expect(translate("Hello", controller.signal)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("splits UTF-8 within the anonymous API limit without losing text", () => {
    const text = "Maps show café 東京 locations. ".repeat(40).trim();
    const chunks = translationChunks(text);
    expect(chunks.join("")).toBe(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks)
      expect(new TextEncoder().encode(c).length).toBeLessThanOrEqual(480);
  });
  it("stops at the free quota instead of returning an error as a translation", () => {
    expect(() =>
      parseMemoryTranslation({
        responseStatus: 403,
        quotaFinished: true,
        responseData: { translatedText: "limit" },
      }),
    ).toThrow(/免费额度/);
  });
  it("decodes entities as plain text and leaves unsafe markup inert", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          json(memory("A &amp; B &#39; &#x4e2d; &lt;script&gt;")),
        ),
    );
    expect(
      (await translateMemory("hello", new AbortController().signal))
        .translatedText,
    ).toBe("A & B ' 中 <script>");
  });
});
