import { afterEach, describe, it, expect, vi } from "vitest";
import { lookupBilingual, parseBilingual } from "../src/providers/youdao";
const data = (word: string, definitions: string[], prototype?: string) => ({
  ec: {
    word: [
      {
        "return-phrase": { l: { i: word } },
        ukphone: "test",
        usphone: "test",
        prototype,
        trs: definitions.map((text) => ({ tr: [{ l: { i: [text] } }] })),
      },
    ],
  },
});
const response = (value: unknown) =>
  new Response(JSON.stringify(value), {
    headers: { "Content-Type": "application/json" },
  });
afterEach(() => vi.unstubAllGlobals());
describe("Concise bilingual dictionary", () => {
  it("shows short Chinese senses for addition instead of example sentences", () => {
    const result = parseBilingual(
      data("addition", ["n. 增加；加法；附加物"]),
      "addition",
    );
    expect(result.compactSenses).toEqual([
      { partOfSpeech: "n.", text: "增加；加法；附加物" },
    ]);
    expect(result.meanings).toEqual([]);
    expect(result.detailsStatus).toBe("idle");
  });
  it("normalizes maps to map when exact result is an unrelated acronym", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        response(data("maps", ["abbr. 管理分析与规划系统"], "map")),
      )
      .mockResolvedValueOnce(
        response(data("map", ["n. 地图；映射", "v. 绘制地图；映射"])),
      );
    vi.stubGlobal("fetch", fetch);
    const result = await lookupBilingual("maps", new AbortController().signal);
    expect(result.clickedWord).toBe("maps");
    expect(result.headword).toBe("map");
    expect(result.matchedAs).toBe("base-form");
    expect(result.compactSenses?.map((s) => s.partOfSpeech)).toEqual([
      "n.",
      "v.",
    ]);
    expect(result.compactSenses?.[0].text).toContain("地图");
  });
  it("does not reduce the noun plumbing to the verb plumb", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        response(data("plumbing", ["n. 管道设备；管道工程"], "plumb")),
      );
    vi.stubGlobal("fetch", fetch);
    const result = await lookupBilingual(
      "plumbing",
      new AbortController().signal,
    );
    expect(result.headword).toBe("plumbing");
    expect(result.compactSenses?.[0].text).toContain("管道");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("retains an explicitly uppercase acronym", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        response(data("maps", ["abbr. 管理分析与规划系统"], "map")),
      );
    vi.stubGlobal("fetch", fetch);
    const result = await lookupBilingual("MAPS", new AbortController().signal);
    expect(result.matchedAs).toBe("exact");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("never invents a Chinese entry for a missing technical identifier", () => {
    expect(() => parseBilingual({}, "LdapTemplate")).toThrow(
      "暂无中英词典条目",
    );
  });
  it("does not parse provider text as HTML", () => {
    const result = parseBilingual(
      data("word", ["n. <img onerror=alert(1)>中文词义"]),
      "word",
    );
    expect(result.compactSenses?.[0].text).toContain("<img");
  });
});
