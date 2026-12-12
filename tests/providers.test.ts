import { afterEach, describe, it, expect, vi } from "vitest";
import {
  parseTranslation,
  translationUrl,
  translate,
} from "../src/providers/google-web";
import { parseDictionary, lookup } from "../src/providers/free-dictionary";
import { fetchJson } from "../src/providers/http";
const fixture = [
  {
    word: "encapsulate",
    phonetic: "/ɪnˈkæpsjuleɪt/",
    phonetics: [{ text: "/ɪnˈkæpsjuleɪt/" }, { audio: "" }],
    meanings: [
      {
        partOfSpeech: "verb",
        definitions: [{ definition: "To enclose something." }],
      },
    ],
    sourceUrls: [
      "https://en.wiktionary.org/wiki/encapsulate",
      "javascript:alert(1)",
    ],
  },
];
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
afterEach(() => vi.unstubAllGlobals());
describe("Free providers", () => {
  it("joins translated segments and preserves original text", () => {
    expect(
      parseTranslation(
        [
          [
            ["你好", "Hello"],
            ["世界", "world"],
          ],
        ],
        "Hello world",
      ).translatedText,
    ).toBe("你好世界");
  });
  it.each([null, [], [[]], [[[null]]], [[[""]]]])(
    "rejects invalid translation response %j",
    (value) => expect(() => parseTranslation(value, "hello")).toThrow(),
  );
  it("encodes user text into a fixed, credential-free endpoint", () => {
    const url = translationUrl("hello & key=evil");
    expect(url.origin).toBe("https://translate.googleapis.com");
    expect(url.searchParams.get("q")).toBe("hello & key=evil");
    expect(url.searchParams.has("key")).toBe(false);
    expect(url.searchParams.get("client")).toBe("gtx");
  });
  it("deduplicates IPA, keeps definitions and removes unsafe source links", () => {
    const d = parseDictionary(fixture, "encapsulate");
    expect(d.phonetics).toEqual([{ ipa: "/ɪnˈkæpsjuleɪt/" }]);
    expect(d.meanings[0].definitions[0].en).toBe("To enclose something.");
    expect(d.sourceUrls).toHaveLength(1);
  });
  it("does not invent phonetics when the dictionary has none", () => {
    const d = parseDictionary(
      [{ word: "term", meanings: fixture[0].meanings }],
      "term",
    );
    expect(d.phonetics).toEqual([]);
  });
  it("uses a labelled base form when exact inflection has no IPA", async () => {
    const fn = vi
      .fn()
      .mockResolvedValueOnce(
        json([{ word: "encapsulates", meanings: fixture[0].meanings }]),
      )
      .mockResolvedValueOnce(json(fixture));
    vi.stubGlobal("fetch", fn);
    const d = await lookup("encapsulates", new AbortController().signal);
    expect(d.clickedWord).toBe("encapsulates");
    expect(d.headword).toBe("encapsulate");
    expect(d.matchedAs).toBe("base-form");
    expect(d.phonetics.length).toBe(1);
  });
  it("returns the useful exact entry if base-form supplement is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          json([{ word: "encapsulates", meanings: fixture[0].meanings }]),
        )
        .mockResolvedValueOnce(json({}, 404)),
    );
    const d = await lookup("encapsulates", new AbortController().signal);
    expect(d.headword).toBe("encapsulates");
    expect(d.phonetics).toEqual([]);
  });
  it("falls back only for explicitly mapped forms", async () => {
    const fn = vi.fn().mockResolvedValue(json({}, 404));
    vi.stubGlobal("fetch", fn);
    await expect(
      lookup("LdapTemplate", new AbortController().signal),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("rejects service verification HTML instead of rendering it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>verify</html>", {
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );
    await expect(
      translate("hello", new AbortController().signal),
    ).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });
  it("classifies a rate limit and stops subsequent immediate calls", async () => {
    const fn = vi
      .fn()
      .mockResolvedValue(
        new Response("", { status: 429, headers: { "Retry-After": "60" } }),
      );
    vi.stubGlobal("fetch", fn);
    await expect(
      fetchJson(
        new URL("https://api.dictionaryapi.dev/api/v2/entries/en/rate"),
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(
      fetchJson(
        new URL("https://api.dictionaryapi.dev/api/v2/entries/en/rate"),
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("cannot proxy arbitrary or paid endpoints", async () => {
    for (const url of [
      "https://example.com/",
      "https://translation.googleapis.com/language/translate/v2",
      "https://translate.googleapis.com/language/translate/v2",
      "https://translate.googleapis.com/translate_a/single?key=paid",
    ])
      await expect(
        fetchJson(new URL(url), new AbortController().signal),
      ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });
});
