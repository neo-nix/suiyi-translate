import { afterEach, describe, it, expect, vi } from "vitest";
import {
  googleAudio,
  speechChunks,
  speechUrl,
} from "../src/providers/google-tts";
import { GooglePlayer, type SpeechOwner } from "../src/speech/google-player";
import { deferred } from "./helpers";
const owner: SpeechOwner = {
  key: "tab|panel",
  sessionId: "panel",
  playId: "one",
  tabId: 3,
};
function fixture(
  fetcher = vi
    .fn()
    .mockResolvedValue(new Blob(["mp3"], { type: "audio/mpeg" })),
) {
  const audios: HTMLAudioElement[] = [];
  const notify = vi.fn(),
    revoke = vi.fn();
  const player = new GooglePlayer(
    notify,
    fetcher,
    () => {
      const a = {
        src: "",
        playbackRate: 1,
        preservesPitch: false,
        onended: null,
        onerror: null,
        play: vi.fn().mockResolvedValue(undefined),
        pause: vi.fn(),
        removeAttribute: vi.fn(),
        load: vi.fn(),
      } as unknown as HTMLAudioElement;
      audios.push(a);
      return a;
    },
    () => "blob:clip",
    revoke,
  );
  return { player, audios, notify, revoke, fetcher };
}
afterEach(() => vi.unstubAllGlobals());
describe("Google Translate free audio", () => {
  it("uses only the free web voice endpoint and supported languages", () => {
    const url = speechUrl("hello & key=paid", "en-US");
    expect(url.origin).toBe("https://translate.google.com");
    expect(url.pathname).toBe("/translate_tts");
    expect(url.searchParams.get("q")).toBe("hello & key=paid");
    expect(url.searchParams.has("key")).toBe(false);
    expect(() => speechUrl("hello", "xx")).toThrow();
  });
  it("splits long sentences and Chinese safely without changing the original text", () => {
    for (const text of [
      "The incident happened during a safety experiment. ".repeat(20).trim(),
      "这是中文语音测试。".repeat(50),
    ]) {
      const chunks = speechChunks(text);
      expect(chunks.join("")).toBe(text);
      for (const c of chunks) expect([...c].length).toBeLessThanOrEqual(180);
    }
  });
  it("rejects verification HTML rather than attempting to play it", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("verify", { headers: { "Content-Type": "text/html" } }),
        ),
    );
    await expect(
      googleAudio("hello", "en-US", new AbortController().signal),
    ).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });
  it("accepts an actual audio content type and omits cookies and referrer", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response("mp3", { headers: { "Content-Type": "audio/mpeg" } }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect(
      (await googleAudio("hello", "en-US", new AbortController().signal)).size,
    ).toBe(3);
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
  });
  it("uses the saved playback speed and preserves pitch while changing it live", async () => {
    const { player, audios } = fixture();
    await player.speak(owner, "hello", "en-US", 0.75);
    expect(audios[0].playbackRate).toBe(0.75);
    expect(audios[0].preservesPitch).toBe(true);
    player.setRate(owner.key, 1.25);
    expect(audios[0].playbackRate).toBe(1.25);
    expect(audios[0].play).toHaveBeenCalledTimes(1);
    player.stop();
  });
  it("plays the next segment and releases audio after completion", async () => {
    const { player, audios, notify, revoke } = fixture();
    await player.speak(owner, "one sentence. ".repeat(20), "en-US", 1);
    audios[0].onended?.(new Event("ended"));
    await vi.waitFor(() => expect(audios).toHaveLength(2));
    expect(audios[0].pause).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalled();
    audios[1].onended?.(new Event("ended"));
    await vi.waitFor(() =>
      expect(notify).toHaveBeenLastCalledWith(
        expect.objectContaining({ state: "ended" }),
      ),
    );
    player.stop();
  });
  it("closing while audio loads prevents late playback", async () => {
    const pending = deferred<Blob>();
    const { player, audios } = fixture(
      vi.fn().mockReturnValue(pending.promise),
    );
    const speaking = player.speak(owner, "hello", "en-US", 1);
    player.stop(owner.key, owner.playId);
    pending.resolve(new Blob(["mp3"]));
    await speaking;
    expect(audios).toHaveLength(0);
  });
  it("an older panel or an old stop command cannot stop newer playback", async () => {
    const { player, audios } = fixture();
    await player.speak({ ...owner, playId: "two" }, "hello", "en-US", 1);
    player.stop("other-tab", "two");
    player.stop(owner.key, "one");
    expect(audios[0].pause).not.toHaveBeenCalled();
    player.stop(owner.key, "two");
    expect(audios[0].pause).toHaveBeenCalledTimes(1);
  });
  it("reports a free service failure and does not synthesize a paid fallback", async () => {
    const { player, audios, notify } = fixture(
      vi.fn().mockRejectedValue(new Error("network")),
    );
    await expect(player.speak(owner, "hello", "en-US", 1)).rejects.toThrow();
    expect(audios).toHaveLength(0);
    expect(notify).toHaveBeenLastCalledWith(
      expect.objectContaining({
        state: "error",
        text: expect.stringContaining("系统语音"),
      }),
    );
  });
});
