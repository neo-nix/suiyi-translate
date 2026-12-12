import { describe, it, expect } from "vitest";
import { tokenize, renderTokens } from "../src/content/tokenize";
import {
  validateMessage,
  settingsPatch,
  wordInput,
  textInput,
} from "../src/shared/validation";
describe("Tokenization and input boundaries", () => {
  it.each([
    "The LdapTemplate class encapsulates all plumbing.",
    "Don't change well-known identifiers; UTF-8 works.",
    "first_line\nnext line  ",
    "class_name.someMethod() <b>safe</b>",
  ])("preserves exact original text: %s", (text) => {
    expect(
      tokenize(text)
        .map((t) => t.text)
        .join(""),
    ).toBe(text);
  });
  it("keeps technical identifiers and compound words intact", () => {
    const words = tokenize("LdapTemplate class_name don't well-known")
      .filter((t) => t.word)
      .map((t) => t.text);
    expect(words).toEqual([
      "LdapTemplate",
      "class_name",
      "don't",
      "well-known",
    ]);
  });
  it("renders provider text without interpreting HTML", () => {
    const target = document.createElement("div");
    renderTokens(target, "<img src=x onerror=alert(1)>");
    expect(target.querySelector("img")).toBeNull();
    expect(target.textContent).toBe("<img src=x onerror=alert(1)>");
  });
  it("rejects URLs passed as words and overlong selections", () => {
    expect(() => wordInput("https://example.com")).toThrow();
    expect(() => textInput("a".repeat(2001), 2000)).toThrow();
    expect(() => wordInput("a".repeat(65))).toThrow();
  });
  it("rejects arbitrary proxy messages and unknown settings", () => {
    expect(() =>
      validateMessage({
        version: 1,
        requestId: "x",
        panelSessionId: "y",
        type: "FETCH_URL",
        payload: { url: "https://evil" },
      }),
    ).toThrow();
    expect(() => settingsPatch({ apiKey: "paid" })).toThrow();
    expect(() => settingsPatch({ speechRate: 2 })).toThrow();
  });
});
