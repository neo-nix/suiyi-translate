import { describe, it, expect, vi } from "vitest";
import { SpeechController } from "../src/speech/controller";
function fixture(voices: Partial<SpeechSynthesisVoice>[]) {
  const utterances: SpeechSynthesisUtterance[] = [];
  const synth = {
    getVoices: () => voices,
    speak: vi.fn(),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as SpeechSynthesis;
  const speech = new SpeechController(synth, (text) => {
    const u = { text } as SpeechSynthesisUtterance;
    utterances.push(u);
    return u;
  });
  return { speech, synth, utterances };
}
describe("Local speech", () => {
  it("selects a local voice instead of a matching remote voice", async () => {
    const local = { lang: "en-US", localService: true };
    const { speech, synth, utterances } = fixture([
      { lang: "en-US", localService: false },
      local,
    ]);
    await speech.speak("word", "en-US", 1.25);
    expect(utterances[0].voice).toBe(local);
    expect(utterances[0].rate).toBe(1.25);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    speech.stop();
  });
  it("never speaks using a remote default when local language is unavailable", async () => {
    const { speech, synth } = fixture([{ lang: "en-US", localService: true }]);
    await expect(speech.speak("中文", "zh-CN", 1)).rejects.toThrow("中文");
    expect(synth.speak).not.toHaveBeenCalled();
  });
  it("stops previous speech and ignores its stale end callback", async () => {
    const { speech, synth, utterances } = fixture([
      { lang: "en-US", localService: true },
    ]);
    await speech.speak("first", "en-US", 0.75);
    await speech.speak("second", "en-US", 1);
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    await speech.changeRate(1.5);
    expect(utterances[2].text).toBe("second");
    expect(utterances[2].rate).toBe(1.5);
    expect(synth.cancel).toHaveBeenCalledTimes(2);
    speech.stop();
  });
  it("stop during voice resolution prevents delayed playback", async () => {
    const { speech, synth } = fixture([{ lang: "en-US", localService: true }]);
    const pending = speech.speak("first", "en-US", 1);
    speech.stop();
    await pending;
    expect(synth.speak).not.toHaveBeenCalled();
  });
});
