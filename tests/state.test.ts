import { describe, it, expect } from "vitest";
import { ReadingState } from "../src/content/state";
import { entry } from "./helpers";
describe("Reading state", () => {
  it("keeps the original sentence object and translation while looking up words", () => {
    const s = new ReadingState();
    const v = s.beginSentence("The class encapsulates plumbing.");
    s.setTranslation(v, "类封装了底层工作。");
    const original = s.sentence;
    const t = s.beginWord("encapsulates");
    s.setWord(t, entry());
    expect(s.sentence).toBe(original);
    expect(s.sentence.translated).toBe("类封装了底层工作。");
  });
  it("ignores delayed A after a newer B request", () => {
    const s = new ReadingState();
    s.beginSentence("A B");
    const a = s.beginWord("A");
    const b = s.beginWord("B");
    expect(s.setWord(b, entry("B"))).toBe(true);
    expect(s.setWord(a, entry("A"))).toBe(false);
    expect(s.word.entry?.headword).toBe("B");
  });
  it("rejects sentence and word responses from the previous sentence", () => {
    const s = new ReadingState();
    const v = s.beginSentence("old");
    const token = s.beginWord("old");
    s.beginSentence("new");
    expect(s.setTranslation(v, "迟到")).toBe(false);
    expect(s.setWord(token, entry())).toBe(false);
    expect(s.sentence.text).toBe("new");
  });
  it("can go back, go forward, and branch history without modifying sentence", () => {
    const s = new ReadingState();
    s.beginSentence("context");
    s.setWord(s.beginWord("one"), entry("one"));
    s.setWord(s.beginWord("two"), entry("two"));
    expect(s.navigate(-1)).toBe(true);
    expect(s.word.clicked).toBe("one");
    expect(s.navigate(1)).toBe(true);
    s.navigate(-1);
    s.setWord(s.beginWord("three"), entry("three"));
    expect(s.navigate(1)).toBe(false);
    expect(s.history.map((x) => x.headword)).toEqual(["one", "three"]);
    expect(s.sentence.text).toBe("context");
  });
  it("bounds history at 30 and invalidates after close", () => {
    const s = new ReadingState();
    s.beginSentence("context");
    for (let i = 0; i < 35; i++)
      s.setWord(s.beginWord(String(i)), entry(String(i)));
    expect(s.history).toHaveLength(30);
    expect(s.historyIndex).toBe(29);
    const token = s.beginWord("late");
    s.invalidate();
    expect(s.setWord(token, entry())).toBe(false);
  });
});
