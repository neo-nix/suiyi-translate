import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { ReadingController } from "../src/content/controller";
import { entry, deferred } from "./helpers";
import {
  DEFAULT_SETTINGS,
  type Message,
  type DictionaryEntry,
} from "../src/shared/types";
let controller: ReadingController | undefined;
let lookup: (word: string) => Promise<DictionaryEntry>;
let details: (word: string) => Promise<DictionaryEntry>;
beforeEach(() => {
  lookup = async (word) => entry(word);
  details = async (word) => entry(word);
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      sendMessage: vi.fn(async (m: Message) => {
        let data: unknown;
        switch (m.type) {
          case "GET_SETTINGS":
            data = DEFAULT_SETTINGS;
            break;
          case "LOOKUP_WORD":
            data = await lookup(m.payload.word as string);
            break;
          case "LOOKUP_WORD_DETAILS":
            data = await details(m.payload.word as string);
            break;
          case "TRANSLATE_SENTENCE":
          case "TRANSLATE_DEFINITION":
            data = {
              translatedText: "测试译文",
              sourceText: m.payload.text,
              provider: "google-web",
            };
            break;
          default:
            data = true;
        }
        return { requestId: m.requestId, ok: true, data };
      }),
    },
    storage: { onChanged: { addListener: vi.fn(), removeListener: vi.fn() } },
  });
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});
afterEach(() => {
  controller?.destroy();
  controller = undefined;
  document.body.replaceChildren();
  document.getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
});
describe("Integrated reading panel", () => {
  it("dismisses on an outside click", async () => {
    controller = new ReadingController();
    await controller.show("A sentence.");
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, composed: true }),
    );
    expect(controller.panel.host.isConnected).toBe(false);
  });
  it("keeps the panel open for word, speed, and other interactions inside its shadow root", async () => {
    controller = new ReadingController();
    await controller.show("A sentence.");
    for (const target of [
      controller.panel.original,
      controller.panel.rate,
      controller.panel.stop,
    ])
      target.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, composed: true }),
      );
    expect(controller.panel.host.isConnected).toBe(true);
  });

  it("loads details only on request and keeps compact meanings and sentence", async () => {
    lookup = async (word) => ({
      ...entry(word),
      provider: "youdao",
      meanings: [],
      compactSenses: [{ partOfSpeech: "n.", text: "增加；加法" }],
      detailsStatus: "idle",
    });
    details = async (word) => ({
      ...entry(word),
      meanings: [
        {
          partOfSpeech: "noun",
          definitions: [
            {
              en: "An increase.",
              example: "The addition is useful.",
              zhStatus: "idle",
            },
          ],
        },
      ],
    });
    controller = new ReadingController();
    await controller.show("An addition to the library.");
    await controller.query("addition");
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "LOOKUP_WORD_DETAILS" }),
    );
    controller.panel.dictionary
      .querySelector<HTMLButtonElement>(".more")!
      .click();
    await vi.waitFor(() =>
      expect(
        controller!.panel.dictionary.querySelector(".example")?.textContent,
      ).toBe("例句：The addition is useful."),
    );
    expect(
      controller.panel.dictionary.querySelector(".compact-meanings")
        ?.textContent,
    ).toContain("增加；加法");
    expect(controller.panel.translation.textContent).toBe("测试译文");
    controller.panel.dictionary
      .querySelector<HTMLElement>('[data-word="increase"]')!
      .click();
    await vi.waitFor(() =>
      expect(controller!.state.word.entry?.clickedWord).toBe("increase"),
    );
    expect(controller.panel.original.textContent).toBe(
      "An addition to the library.",
    );
  });
  it("does not overwrite a newer word with late English details", async () => {
    lookup = async (word) => ({
      ...entry(word),
      provider: "youdao",
      meanings: [],
      compactSenses: [{ partOfSpeech: "n.", text: word }],
      detailsStatus: "idle",
    });
    const pending = deferred<DictionaryEntry>();
    details = () => pending.promise;
    controller = new ReadingController();
    await controller.show("An addition to the maps.");
    await controller.query("addition");
    controller.panel.dictionary
      .querySelector<HTMLButtonElement>(".more")!
      .click();
    await controller.query("maps");
    pending.resolve(entry("addition"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(controller.state.word.entry?.clickedWord).toBe("maps");
    expect(controller.panel.dictionary.querySelector(".meaning-en")).toBeNull();
  });

  it("automatically shows concise meanings when the original selection is a single word", async () => {
    lookup = async (word) => ({
      ...entry(word),
      provider: "youdao",
      headword: "map",
      matchedAs: "base-form",
      meanings: [],
      compactSenses: [
        { partOfSpeech: "n.", text: "地图；映射" },
        { partOfSpeech: "v.", text: "绘制地图；映射" },
      ],
      detailsStatus: "idle",
    });
    controller = new ReadingController();
    await controller.show("maps", {
      left: 180,
      right: 250,
      top: 200,
      bottom: 225,
    });
    await vi.waitFor(() =>
      expect(controller!.panel.dictionary.textContent).toContain("地图；映射"),
    );
    expect(controller.panel.dictionary.textContent).toContain("绘制地图；映射");
    expect(controller.panel.dictionary.textContent).toContain(
      "展开英文释义与例句",
    );
    expect(controller.panel.original.textContent).toBe("maps");
    expect(controller.panel.dictionary.querySelector(".meaning-en")).toBeNull();
  });
  it("prioritizes Chinese word senses and labels an example separately when details are requested", async () => {
    lookup = async (word) => ({
      ...entry(word),
      provider: "youdao",
      compactSenses: [{ partOfSpeech: "n.", text: "增加；加法" }],
      meanings: [],
      detailsStatus: "idle",
    });
    controller = new ReadingController();
    await controller.show("An addition to the library.");
    await controller.query("addition");
    expect(
      controller.panel.dictionary.querySelector('[aria-label="简明中文词义"]')
        ?.textContent,
    ).toContain("增加；加法");
    expect(controller.panel.dictionary.querySelector(".example")).toBeNull();
    expect(controller.panel.original.textContent).toBe(
      "An addition to the library.",
    );
  });
  it("clicks a word despite the original selection still existing on the page", async () => {
    const page = document.createElement("p");
    page.textContent = "original page selection";
    document.body.append(page);
    const range = document.createRange();
    range.selectNodeContents(page);
    document.getSelection()!.addRange(range);
    controller = new ReadingController();
    await controller.show("The class encapsulates plumbing.");
    const original = controller.panel.original;
    const sentenceNode = original.firstChild;
    const word = original.querySelector<HTMLElement>(
      '[data-word="encapsulates"]',
    )!;
    word.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    word.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }),
    );
    await vi.waitFor(() =>
      expect(controller!.state.word.entry?.clickedWord).toBe("encapsulates"),
    );
    expect(original.firstChild).toBe(sentenceNode);
    expect(controller.panel.translation.textContent).toBe("测试译文");
  });
  it("retains the sentence while a real DOM word query fails", async () => {
    lookup = async () => {
      throw new Error("network");
    };
    controller = new ReadingController();
    await controller.show("Original context.");
    await controller.query("missing");
    expect(controller.panel.original.textContent).toBe("Original context.");
    expect(controller.panel.translation.textContent).toBe("测试译文");
    expect(controller.panel.dictionary.textContent).toContain("重试查词");
  });
  it("does not render a late word response after closing", async () => {
    const pending = deferred<DictionaryEntry>();
    lookup = () => pending.promise;
    controller = new ReadingController();
    await controller.show("Original context.");
    const query = controller.query("late");
    controller.close();
    pending.resolve(entry("late"));
    await query;
    expect(controller.panel.host.isConnected).toBe(false);
    expect(controller.state.word.entry).toBeUndefined();
  });
  it("supports keyboard lookup and back navigation without replacing sentence DOM", async () => {
    controller = new ReadingController();
    await controller.show("First second.");
    const firstNode = controller.panel.original.firstChild;
    const word = controller.panel.original.querySelector<HTMLElement>(
      '[data-word="First"]',
    )!;
    word.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await vi.waitFor(() =>
      expect(controller!.state.word.entry?.headword).toBe("First"),
    );
    await controller.query("second");
    controller.panel.back.click();
    expect(controller.state.word.entry?.headword).toBe("First");
    expect(controller.panel.original.firstChild).toBe(firstNode);
  });
});
