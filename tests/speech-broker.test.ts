import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import type { SpeechOwner } from "../src/speech/google-player";
import { deferred } from "./helpers";
let broker: typeof import("../src/background/speech");
let exists: boolean;
const owner: SpeechOwner = {
  key: "tab|panel",
  sessionId: "panel",
  playId: "one",
  tabId: 3,
  documentId: "document",
};
beforeEach(async () => {
  vi.resetModules();
  exists = false;
  vi.stubGlobal("chrome", {
    runtime: {
      id: "extension",
      getURL: (p: string) => "chrome-extension://extension/" + p,
      ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
      getContexts: vi.fn(async () => (exists ? [{}] : [])),
      sendMessage: vi.fn().mockResolvedValue({ ok: true }),
    },
    offscreen: {
      Reason: { AUDIO_PLAYBACK: "AUDIO_PLAYBACK" },
      createDocument: vi.fn(async () => {
        exists = true;
      }),
    },
    tabs: { sendMessage: vi.fn().mockResolvedValue(undefined) },
  });
  broker = await import("../src/background/speech");
});
afterEach(() => vi.unstubAllGlobals());
describe("Offscreen speech lifecycle", () => {
  it("creates a single document for concurrent requests and starts only the newest", async () => {
    const pending = deferred<void>();
    vi.mocked(chrome.offscreen.createDocument).mockImplementation(async () => {
      await pending.promise;
      exists = true;
    });
    const first = broker.speechCommand("SPEAK", owner, {
      text: "one",
      lang: "en-US",
      rate: 1,
    });
    const second = broker.speechCommand(
      "SPEAK",
      { ...owner, playId: "two" },
      { text: "two", lang: "en-US", rate: 0.75 },
    );
    await vi.waitFor(() =>
      expect(chrome.offscreen.createDocument).toHaveBeenCalledTimes(1),
    );
    pending.resolve(undefined);
    await Promise.all([first, second]);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ command: "SPEAK", text: "two", rate: 0.75 }),
    );
  });
  it("closing before document creation completes prevents delayed playback", async () => {
    const pending = deferred<void>();
    vi.mocked(chrome.offscreen.createDocument).mockImplementation(async () => {
      await pending.promise;
      exists = true;
    });
    const speaking = broker.speechCommand("SPEAK", owner, {
      text: "one",
      lang: "en-US",
      rate: 1,
    });
    await vi.waitFor(() =>
      expect(chrome.offscreen.createDocument).toHaveBeenCalled(),
    );
    await broker.speechCommand("STOP_SPEECH", owner, {});
    pending.resolve(undefined);
    await speaking;
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
  });
  it("reuses the document after background state is recreated and scopes stop to its owner", async () => {
    exists = true;
    await broker.speechCommand("STOP_SPEECH", owner, {});
    expect(chrome.offscreen.createDocument).not.toHaveBeenCalled();
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ command: "STOP_SPEECH", owner }),
    );
  });
  it("accepts status only from the extension player and routes to the original document", () => {
    const message = { owner, state: "playing" as const, text: "正在朗读" };
    broker.relaySpeechStatus(message, {
      id: "extension",
      url: "https://example.com/",
    });
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    broker.relaySpeechStatus(message, {
      id: "extension",
      url: "chrome-extension://extension/offscreen/index.html",
    });
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ target: "margin-speech-event" }),
      { documentId: "document" },
    );
  });
});
