import { AppError } from "../shared/errors";
import type { SpeechRate } from "../shared/types";
export class SpeechController {
  private serial = 0;
  private current?: { text: string; lang: string };
  constructor(
    private synthesis: SpeechSynthesis = window.speechSynthesis,
    private makeUtterance = (text: string) =>
      new SpeechSynthesisUtterance(text),
    private onStatus: (text: string) => void = () => {},
  ) {}
  async voices(): Promise<SpeechSynthesisVoice[]> {
    if (!this.synthesis) return [];
    const current = this.synthesis.getVoices().filter((v) => v.localService);
    if (current.length) return current;
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.synthesis.removeEventListener("voiceschanged", changed);
        resolve(this.synthesis.getVoices().filter((v) => v.localService));
      };
      const changed = () => {
        if (this.synthesis.getVoices().length) done();
      };
      const timer = setTimeout(done, 1800);
      this.synthesis.addEventListener("voiceschanged", changed);
    });
  }
  async speak(text: string, lang: string, rate: SpeechRate) {
    const serial = ++this.serial;
    if (this.current) this.synthesis.cancel();
    this.current = undefined;
    const voices = await this.voices();
    if (serial !== this.serial) return;
    const voice =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.split("-")[0]));
    if (!voice) {
      this.onStatus("暂无对应语言的本地语音");
      throw new AppError(
        "PROVIDER_UNAVAILABLE",
        `系统缺少${lang.startsWith("en") ? "英文" : "中文"}本地语音`,
      );
    }
    const utterance = this.makeUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onend = () => {
      if (serial === this.serial) {
        this.current = undefined;
        this.onStatus("");
      }
    };
    utterance.onerror = () => {
      if (serial === this.serial) {
        this.current = undefined;
        this.onStatus("朗读未能完成，请重试");
      }
    };
    this.current = { text, lang };
    this.onStatus("正在朗读");
    this.synthesis.speak(utterance);
  }
  stop() {
    this.serial++;
    if (this.current) this.synthesis?.cancel();
    this.current = undefined;
    this.onStatus("");
  }
  async changeRate(rate: SpeechRate) {
    const current = this.current;
    if (current) await this.speak(current.text, current.lang, rate);
  }
}
