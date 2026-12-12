import { apiError, AppError } from "../shared/errors";
import type { SpeechRate } from "../shared/types";
import { googleAudio, speechChunks } from "../providers/google-tts";
export interface SpeechOwner {
  key: string;
  sessionId: string;
  playId: string;
  tabId?: number;
  documentId?: string;
}
export interface SpeechStatus {
  owner: SpeechOwner;
  state: "loading" | "playing" | "ended" | "error";
  text: string;
}
export class GooglePlayer {
  private serial = 0;
  private owner?: SpeechOwner;
  private audio?: HTMLAudioElement;
  private url?: string;
  private abort?: AbortController;
  private rate: SpeechRate = 0.75;
  constructor(
    private notify: (status: SpeechStatus) => void,
    private fetchAudio = googleAudio,
    private makeAudio = () => new Audio(),
    private makeUrl = (blob: Blob) => URL.createObjectURL(blob),
    private revokeUrl = (url: string) => URL.revokeObjectURL(url),
  ) {}
  private release() {
    this.abort?.abort();
    this.abort = undefined;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = undefined;
    }
    if (this.url) this.revokeUrl(this.url);
    this.url = undefined;
  }
  stop(ownerKey?: string, playId?: string) {
    if (ownerKey && this.owner?.key !== ownerKey) return;
    if (playId && this.owner?.playId !== playId) return;
    const owner = this.owner;
    this.serial++;
    this.release();
    this.owner = undefined;
    if (owner) this.notify({ owner, state: "ended", text: "" });
  }
  setRate(ownerKey: string, rate: SpeechRate) {
    if (this.owner?.key !== ownerKey) return;
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = rate;
  }
  async speak(
    owner: SpeechOwner,
    text: string,
    lang: string,
    rate: SpeechRate,
  ) {
    const chunks = speechChunks(text);
    this.stop();
    this.owner = owner;
    this.rate = rate;
    const serial = ++this.serial;
    const next = async (index: number): Promise<void> => {
      if (serial !== this.serial) return;
      this.release();
      if (index >= chunks.length) {
        this.owner = undefined;
        this.notify({ owner, state: "ended", text: "" });
        return;
      }
      this.notify({ owner, state: "loading", text: "正在加载 Google 语音…" });
      const abort = new AbortController();
      this.abort = abort;
      const timer = setTimeout(
        () =>
          abort.abort(new AppError("TIMEOUT", "Google 语音加载超时，请重试")),
        10000,
      );
      try {
        const blob = await this.fetchAudio(chunks[index], lang, abort.signal);
        if (serial !== this.serial) return;
        this.url = this.makeUrl(blob);
        const audio = this.makeAudio();
        this.audio = audio;
        audio.src = this.url;
        audio.playbackRate = this.rate;
        audio.preservesPitch = true;
        audio.onended = () => {
          void next(index + 1).catch(() => {});
        };
        audio.onerror = () =>
          fail(
            new AppError(
              "PROVIDER_UNAVAILABLE",
              "Google 语音播放失败，可在设置中选择系统语音",
            ),
          );
        await audio.play();
        if (serial !== this.serial) {
          audio.pause();
          return;
        }
        this.notify({
          owner,
          state: "playing",
          text: "正在朗读 · Google Translate",
        });
      } catch (error) {
        if (serial !== this.serial) return;
        fail(error);
        throw error;
      } finally {
        clearTimeout(timer);
      }
    };
    const fail = (error: unknown) => {
      if (serial !== this.serial) return;
      this.release();
      this.owner = undefined;
      this.serial++;
      this.notify({
        owner,
        state: "error",
        text:
          "Google 语音不可用：" +
          apiError(error).message +
          "。可在设置中选择系统语音。",
      });
    };
    await next(0);
  }
}
