import { createClient } from "../shared/messages";
import { apiError } from "../shared/errors";
import { textInput, wordInput } from "../shared/validation";
import {
  DEFAULT_SETTINGS,
  type Definition,
  type DictionaryEntry,
  type Settings,
  type SpeechRate,
  type TranslationResult,
} from "../shared/types";
import { SpeechPlayback } from "../speech/playback";
import { Panel } from "../ui/panel";
import { ReadingState } from "./state";
import { selectionAnchor, type SelectionAnchor } from "./position";
export class ReadingController {
  readonly state = new ReadingState();
  readonly panel = new Panel();
  private sentenceClient = createClient();
  private wordClient = createClient();
  private settingsClient = createClient();
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private visible = false;
  private count = 3;
  private settingsReady: Promise<void>;
  private speech: SpeechPlayback;
  private pointer?: { x: number; y: number };
  private definitionTargets = new Map<Definition, HTMLElement>();
  private anchor?: SelectionAnchor;
  constructor() {
    this.speech = new SpeechPlayback((text) => this.panel.message(text));
    document.addEventListener("pointerdown", this.outsidePointer, true);
    this.settingsReady = this.loadSettings();
    const p = this.panel;
    p.close.onclick = () => this.close();
    p.options.onclick = () => {
      void this.settingsClient
        .send("OPEN_OPTIONS")
        .catch((e) => p.message(apiError(e).message, true));
    };
    p.stop.onclick = () => this.speech.stop();
    p.onDefinitionRetry = (definition) => {
      definition.zhStatus = "idle";
      this.renderEntry();
    };
    p.onLoadDetails = () => {
      void this.loadDetails();
    };
    p.speakOriginal.onclick = () =>
      this.play(this.state.sentence.text, "en-US");
    p.speakTranslation.onclick = () =>
      this.play(this.state.sentence.translated, "zh-CN");
    p.rate.onchange = () => {
      void this.saveRate(Number(p.rate.value) as SpeechRate);
    };
    p.back.onclick = () => this.navigate(-1);
    p.forward.onclick = () => this.navigate(1);
    p.panel.addEventListener("pointerdown", (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
    });
    p.panel.addEventListener("click", (e) => {
      const target = (e.target as Element).closest<HTMLElement>("[data-word]");
      if (!target) return;
      const moved =
        this.pointer &&
        Math.hypot(e.clientX - this.pointer.x, e.clientY - this.pointer.y) > 4;
      const selection =
        (
          p.root as ShadowRoot & { getSelection?: () => Selection | null }
        ).getSelection?.() ?? document.getSelection();
      const selectingInside =
        selection?.anchorNode?.getRootNode() === p.root &&
        !!selection.toString().trim();
      if (moved || selectingInside) return;
      void this.query(target.dataset.word!);
    });
    p.panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this.close();
        return;
      }
      const target = (e.target as Element).closest<HTMLElement>("[data-word]");
      if (target && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        void this.query(target.dataset.word!);
      }
    });
  }
  private loadSettings() {
    return this.settingsClient
      .send<Settings>("GET_SETTINGS")
      .then((s) => this.applySettings(s))
      .catch((error) => this.panel.message(apiError(error).message, true));
  }
  refreshSettings() {
    this.settingsReady = this.loadSettings();
  }
  private applySettings(settings: Settings) {
    this.settings = settings;
    this.panel.rate.value = String(settings.speechRate);
    this.panel.panel.dataset.theme = settings.theme;
    this.speech.setSource(settings.speechSource);
    this.panel.speechSource.textContent =
      settings.speechSource === "local" ? "系统语音" : "Google 语音";
  }
  private outsidePointer = (event: PointerEvent) => {
    if (!this.visible) return;
    if (
      event
        .composedPath()
        .some(
          (node) =>
            node === this.panel.host ||
            (node instanceof HTMLElement &&
              node.id === "margin-translate-trigger"),
        )
    )
      return;
    this.close();
  };
  private async saveRate(rate: SpeechRate) {
    const previous = this.settings.speechRate;
    let saved: Settings;
    try {
      saved = await this.settingsClient.send<Settings>("PATCH_SETTINGS", {
        speechRate: rate,
      });
      this.applySettings(saved);
      this.panel.message("语速已保存");
    } catch (error) {
      this.panel.rate.value = String(previous);
      this.panel.message("设置未保存：" + apiError(error).message, true);
      return;
    }
    try {
      await this.speech.changeRate(saved.speechRate);
    } catch (error) {
      this.panel.message("语速已保存；" + apiError(error).message, true);
    }
  }
  async show(raw: string, anchor?: SelectionAnchor) {
    this.visible = true;
    this.anchor = anchor ?? selectionAnchor() ?? this.anchor;
    this.panel.mount(this.anchor);
    let text: string;
    try {
      text = textInput(raw, 2000);
    } catch (e) {
      this.panel.message(apiError(e).message, true);
      return;
    }
    this.sentenceClient.cancelAll();
    this.cancelWordWork();
    this.speech.stop();
    const version = this.state.beginSentence(text);
    this.panel.showSentence(text);
    this.count = 3;
    try {
      const word = wordInput(text);
      await this.query(word);
      if (!this.visible || version !== this.state.sentence.version) return;
      const entry = this.state.word.entry;
      const senses =
        entry?.clickedWord === word ? entry.compactSenses : undefined;
      if (senses?.length) {
        const translated = senses
          .map((s) => `${s.partOfSpeech} ${s.text}`)
          .join("\n");
        this.state.setTranslation(version, translated);
        this.panel.showTranslation(translated, "youdao");
        return;
      }
    } catch {
      /* Sentences only query words when clicked. */
    }
    try {
      const result = await this.sentenceClient.send<TranslationResult>(
        "TRANSLATE_SENTENCE",
        { text },
      );
      if (
        this.visible &&
        this.state.setTranslation(version, result.translatedText)
      )
        this.panel.showTranslation(result.translatedText, result.provider);
    } catch (error) {
      if (!this.visible || version !== this.state.sentence.version) return;
      this.state.sentence.status = "error";
      this.state.sentence.error = apiError(error).message;
      this.panel.translationError(this.state.sentence.error, () => {
        void this.show(text, this.anchor);
      });
    }
  }
  async query(raw: string) {
    let word: string;
    try {
      word = wordInput(raw);
    } catch (error) {
      this.panel.message(apiError(error).message, true);
      return;
    }
    this.cancelWordWork();
    const token = this.state.beginWord(word);
    this.panel.wordLoading(word);
    this.updateHistory();
    this.count = 3;
    for (const span of this.panel.original.querySelectorAll<HTMLElement>(
      "[data-word]",
    ))
      span.classList.toggle("active", span.dataset.word === word);
    try {
      const entry = await this.wordClient.send<DictionaryEntry>("LOOKUP_WORD", {
        word,
      });
      if (this.visible && this.state.setWord(token, entry)) this.renderEntry();
    } catch (error) {
      if (!this.visible || !this.state.matches(token)) return;
      this.state.word.status = "error";
      this.state.word.error = apiError(error).message;
      this.panel.wordError(
        word,
        this.state.word.error,
        () => {
          void this.query(word);
        },
        () => this.play(word, "en-US"),
      );
      this.updateHistory();
    }
  }
  private cancelWordWork() {
    this.wordClient.cancelAll();
    for (const entry of this.state.history) {
      if (entry.detailsStatus === "loading") entry.detailsStatus = "idle";
      for (const meaning of entry.meanings)
        for (const definition of meaning.definitions)
          if (definition.zhStatus === "loading") definition.zhStatus = "idle";
    }
    this.definitionTargets.clear();
  }
  private navigate(delta: number) {
    this.cancelWordWork();
    if (this.state.navigate(delta)) {
      this.count = 3;
      this.renderEntry();
    }
  }
  private updateHistory() {
    this.panel.back.disabled = this.state.historyIndex <= 0;
    this.panel.forward.disabled =
      this.state.historyIndex < 0 ||
      this.state.historyIndex >= this.state.history.length - 1;
  }
  private renderEntry() {
    const entry = this.state.word.entry;
    if (!entry) return;
    const token = {
      version: this.state.sentence.version,
      sequence: this.state.word.sequence,
    };
    const targets = this.panel.showEntry(
      entry,
      this.count,
      () => this.play(entry.clickedWord, "en-US"),
      () => {
        this.count += 3;
        this.renderEntry();
      },
    );
    this.definitionTargets = targets;
    this.updateHistory();
    void this.translateDefinitions(targets, token);
  }
  private async loadDetails() {
    const entry = this.state.word.entry;
    if (!entry || entry.detailsStatus === "loading") return;
    const token = {
      version: this.state.sentence.version,
      sequence: this.state.word.sequence,
    };
    entry.detailsStatus = "loading";
    entry.detailsError = undefined;
    this.renderEntry();
    try {
      const details = await this.wordClient.send<DictionaryEntry>(
        "LOOKUP_WORD_DETAILS",
        { word: entry.headword },
      );
      if (!this.visible || !this.state.matches(token)) return;
      entry.meanings = details.meanings;
      entry.detailsSourceUrl = details.sourceUrls[0];
      entry.license = details.license;
      entry.detailsStatus = "success";
    } catch (error) {
      if (!this.visible || !this.state.matches(token)) return;
      entry.detailsStatus = "error";
      entry.detailsError = apiError(error).message;
    }
    this.renderEntry();
  }
  private async translateDefinitions(
    targets: Map<Definition, HTMLElement>,
    token: { version: number; sequence: number },
  ) {
    for (const [definition, target] of targets) {
      if (!this.visible || !this.state.matches(token)) return;
      if (definition.zh || definition.zhStatus === "loading") continue;
      if ([...definition.en].length > 500) {
        definition.zhStatus = "error";
        this.panel.updateDefinition(target, definition);
        continue;
      }
      definition.zhStatus = "loading";
      this.panel.updateDefinition(target, definition);
      try {
        const result = await this.wordClient.send<TranslationResult>(
          "TRANSLATE_DEFINITION",
          { text: definition.en },
        );
        if (!this.visible || !this.state.matches(token)) return;
        definition.zh = result.translatedText;
        definition.zhStatus = "success";
      } catch {
        if (!this.visible || !this.state.matches(token)) return;
        definition.zhStatus = "error";
      }
      const currentTarget = this.definitionTargets.get(definition);
      if (currentTarget?.isConnected)
        this.panel.updateDefinition(currentTarget, definition);
    }
    this.panel.clamp();
  }
  private play(text: string, language: string) {
    if (!text) return;
    const version = this.state.sentence.version;
    void this.settingsReady
      .then(() => {
        if (this.visible && version === this.state.sentence.version)
          return this.speech.speak(text, language, this.settings.speechRate);
      })
      .catch((e) => this.panel.message(apiError(e).message, true));
  }
  close() {
    this.visible = false;
    this.state.invalidate();
    this.sentenceClient.cancelAll();
    this.cancelWordWork();
    this.speech.stop();
    this.panel.hide();
  }
  destroy() {
    this.close();
    document.removeEventListener("pointerdown", this.outsidePointer, true);
    this.speech.destroy();
    this.panel.destroy();
    this.settingsClient.cancelAll();
  }
}
