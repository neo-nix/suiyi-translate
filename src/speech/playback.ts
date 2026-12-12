import { createClient } from "../shared/messages";
import type { SpeechRate, SpeechSource } from "../shared/types";
import { SpeechController } from "./controller";
import type { SpeechStatus } from "./google-player";
export class SpeechPlayback {
  private sessionId = crypto.randomUUID();
  private client = createClient(this.sessionId);
  private local: SpeechController;
  private source: SpeechSource = "google";
  private playId?: string;
  constructor(private onStatus: (text: string) => void = () => {}) {
    this.local = new SpeechController(
      window.speechSynthesis,
      undefined,
      onStatus,
    );
    chrome.runtime.onMessage.addListener(this.listener);
  }
  private listener = (
    message: SpeechStatus & { target?: string },
    sender: chrome.runtime.MessageSender,
  ) => {
    if (
      sender.id !== chrome.runtime.id ||
      message?.target !== "margin-speech-event" ||
      message.owner?.sessionId !== this.sessionId ||
      message.owner.playId !== this.playId
    )
      return;
    if (message.state === "ended" || message.state === "error")
      this.playId = undefined;
    this.onStatus(message.text);
  };
  voices() {
    return this.local.voices();
  }
  setSource(source: SpeechSource) {
    const next = source === "local" ? "local" : "google";
    if (next !== this.source) {
      this.stop();
      this.source = next;
    }
  }
  async speak(text: string, lang: string, rate: SpeechRate) {
    this.stop();
    if (this.source === "local") return this.local.speak(text, lang, rate);
    const playId = crypto.randomUUID();
    this.playId = playId;
    this.onStatus("正在加载 Google 语音…");
    try {
      await this.client.send("SPEAK", { text, lang, rate, playId });
    } catch (error) {
      if (this.playId !== playId) return;
      this.playId = undefined;
      this.onStatus("Google 语音暂不可用，可在设置中选择系统语音");
      throw error;
    }
  }
  stop() {
    this.local.stop();
    if (this.playId) {
      const playId = this.playId;
      this.playId = undefined;
      void this.client.send("STOP_SPEECH", { playId }).catch(() => {});
    }
    this.onStatus("");
  }
  async changeRate(rate: SpeechRate) {
    if (this.source === "local") return this.local.changeRate(rate);
    if (this.playId) await this.client.send("SET_SPEECH_RATE", { rate });
  }
  destroy() {
    this.stop();
    chrome.runtime?.onMessage?.removeListener(this.listener);
  }
}
