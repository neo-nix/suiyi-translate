import styles from "./styles.css?inline";
import {
  RATES,
  type Definition,
  type DictionaryEntry,
  type TranslationResult,
} from "../shared/types";
import { renderTokens } from "../content/tokenize";
import { popupPosition, type SelectionAnchor } from "../content/position";
export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = className;
  n.textContent = text;
  return n;
}
export class Panel {
  host = node("div");
  root: ShadowRoot;
  panel = node("section", "panel");
  original = node("div", "original");
  translation = node("div", "translation");
  translationSource = node("div", "source");
  dictionary = node("aside", "dictionary");
  notice = node("div", "notice");
  rate = node("select");
  speakOriginal = node("button", "play", "▷ 原文");
  speakTranslation = node("button", "play", "▷ 译文");
  stop = node("button", "icon", "■");
  speechSource = node("span", "small muted", "Google 语音");
  close = node("button", "icon close", "×");
  options = node("button", "icon", "⚙");
  back = node("button", "icon", "←");
  forward = node("button", "icon", "→");
  private pointer?: {
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
  };
  private position?: { x: number; y: number };
  private anchor?: SelectionAnchor;
  private dragged = false;
  private observer = new ResizeObserver(() => this.clamp());
  onDefinitionRetry?: (definition: Definition) => void;
  onLoadDetails?: () => void;
  constructor() {
    this.host.id = "margin-translate-root";
    this.root = this.host.attachShadow({ mode: "open" });
    const style = node("style");
    style.textContent = styles;
    this.root.append(style, this.panel);
    this.panel.dataset.theme = "system";
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-label", "随译划词翻译");
    this.panel.tabIndex = -1;
    const head = node("header", "head");
    const brand = node("div", "brand");
    brand.append(node("span", "brand-mark", "译"), node("span", "", "随译"));
    head.append(
      brand,
      node("span", "strap", "读懂一句，再读懂一词"),
      node("span", "spacer"),
      this.options,
      this.close,
    );
    this.options.title = "设置";
    this.options.setAttribute("aria-label", "打开设置");
    this.close.setAttribute("aria-label", "关闭翻译面板");
    const body = node("div", "body");
    const sentence = node("section", "sentence");
    const label = node("div", "eyebrow");
    label.append(
      node("span", "", "ENGLISH"),
      node("span", "pill", "点击单词查词"),
    );
    sentence.append(label, this.original);
    const translated = node("div", "translation-wrap");
    translated.append(
      node("div", "eyebrow", "简体中文"),
      this.translation,
      this.translationSource,
    );
    sentence.append(translated);
    body.append(sentence, this.dictionary);
    const footer = node("footer", "footer");
    this.stop.title = "停止朗读";
    this.stop.setAttribute("aria-label", "停止朗读");
    const speed = node("label", "speed");
    speed.append(node("span", "", "语速"), this.rate);
    this.rate.setAttribute("aria-label", "朗读速度");
    for (const rate of RATES) {
      const option = node("option", "", `${rate}×`);
      option.value = String(rate);
      this.rate.append(option);
    }
    this.rate.value = "0.75";
    footer.append(
      this.speakOriginal,
      this.speakTranslation,
      this.stop,
      this.speechSource,
      speed,
    );
    this.notice.setAttribute("role", "status");
    this.notice.setAttribute("aria-live", "polite");
    this.panel.append(head, body, this.notice, footer);
    this.speakTranslation.disabled = true;
    head.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button")) return;
      const r = this.host.getBoundingClientRect();
      this.dragged = true;
      this.pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: r.left,
        top: r.top,
      };
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (!this.pointer) return;
      this.position = {
        x: this.pointer.left + e.clientX - this.pointer.x,
        y: this.pointer.top + e.clientY - this.pointer.y,
      };
      this.clamp();
    });
    head.addEventListener("pointerup", () => {
      this.pointer = undefined;
    });
    head.addEventListener("pointercancel", () => {
      this.pointer = undefined;
    });
    window.addEventListener("resize", this.resize);
    this.observer.observe(this.panel);
  }
  private resize = () => this.clamp();
  mount(anchor?: SelectionAnchor) {
    if (!this.host.isConnected) document.documentElement.append(this.host);
    this.host.hidden = false;
    this.anchor = anchor;
    this.dragged = false;
    this.position = { x: anchor?.left ?? 12, y: (anchor?.bottom ?? 12) + 10 };
    this.clamp();
    this.panel.focus({ preventScroll: true });
  }
  clamp() {
    if (!this.position || !this.host.isConnected) return;
    const r = this.host.getBoundingClientRect();
    if (this.anchor && !this.dragged) {
      const placement = popupPosition(
        this.anchor,
        { width: r.width, height: r.height },
        { width: innerWidth, height: innerHeight },
      );
      this.position = { x: placement.x, y: placement.y };
      this.host.style.setProperty(
        "--margin-panel-height",
        `${placement.maxHeight}px`,
      );
      this.host.style.setProperty(
        "--margin-body-height",
        `${Math.max(60, placement.maxHeight - 150)}px`,
      );
    } else {
      this.host.style.removeProperty("--margin-panel-height");
      this.host.style.removeProperty("--margin-body-height");
    }
    this.position.x = Math.max(
      12,
      Math.min(this.position.x, innerWidth - r.width - 12),
    );
    this.position.y = Math.max(
      12,
      Math.min(this.position.y, innerHeight - r.height - 12),
    );
    this.host.style.setProperty("--margin-x", `${this.position.x}px`);
    this.host.style.setProperty("--margin-y", `${this.position.y}px`);
  }
  message(text: string, error = false) {
    this.notice.textContent = text;
    this.notice.className = "notice" + (error ? " error" : "");
  }
  showSentence(text: string) {
    renderTokens(this.original, text);
    this.translation.textContent = "正在翻译";
    this.translation.className = "translation muted loading";
    this.translationSource.replaceChildren();
    this.speakTranslation.disabled = true;
    this.emptyDictionary();
    this.message("");
    this.clamp();
  }
  showTranslation(
    text: string,
    provider?: TranslationResult["provider"] | "youdao",
  ) {
    this.translation.textContent = text;
    this.translation.className = "translation";
    this.speakTranslation.disabled = false;
    this.translationSource.replaceChildren();
    const source = node(
      "a",
      "",
      provider === "mymemory"
        ? "Powered by MyMemory · 免费翻译"
        : provider === "youdao"
          ? "有道词典 · 中文词义"
          : "Google · 免费翻译",
    );
    source.href =
      provider === "mymemory"
        ? "https://mymemory.translated.net/"
        : provider === "youdao"
          ? "https://dict.youdao.com/"
          : "https://translate.google.com/";
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    this.translationSource.append(source);
    this.clamp();
  }
  translationError(message: string, retry: () => void) {
    this.translation.replaceChildren(node("div", "error small", message));
    const button = node("button", "retry", "重新翻译");
    button.onclick = retry;
    this.translation.append(button);
    this.translation.className = "translation";
    this.clamp();
  }
  emptyDictionary() {
    this.dictionary.replaceChildren(
      node("div", "eyebrow", "词典 · DICTIONARY"),
    );
    const empty = node("div", "dict-empty");
    empty.append(
      node("div", "empty-glyph", "Aa"),
      node("div", "", "点击左侧英文单词"),
      node("div", "small", "音标和释义将在这里展开"),
    );
    this.dictionary.append(empty);
    this.clamp();
  }
  wordHeader(word: string) {
    this.dictionary.replaceChildren();
    const label = node("div", "eyebrow");
    const history = node("div", "history");
    this.back.title = "上一个词";
    this.back.setAttribute("aria-label", "上一个词");
    this.forward.title = "下一个词";
    this.forward.setAttribute("aria-label", "下一个词");
    history.append(this.back, this.forward);
    label.append(node("span", "", "词典 · DICTIONARY"), history);
    this.dictionary.append(label, node("div", "dict-word", word));
  }
  wordLoading(word: string) {
    this.wordHeader(word);
    this.dictionary.append(node("p", "small muted loading", "正在查词"));
    this.clamp();
  }
  wordError(
    word: string,
    message: string,
    retry: () => void,
    speak: () => void,
  ) {
    this.wordHeader(word);
    const play = node("button", "play", "▷ 单词朗读");
    play.onclick = speak;
    const button = node("button", "retry", "重试查词");
    button.onclick = retry;
    this.dictionary.append(play, node("p", "small muted", message), button);
    this.clamp();
  }
  showEntry(
    entry: DictionaryEntry,
    count: number,
    speak: () => void,
    more: () => void,
  ): Map<Definition, HTMLElement> {
    this.wordHeader(entry.headword);
    if (
      entry.matchedAs === "base-form" ||
      entry.clickedWord.toLowerCase() !== entry.headword.toLowerCase()
    )
      this.dictionary.append(
        node(
          "div",
          "base-form",
          `${entry.clickedWord} → ${entry.headword} · 以下为词头音标`,
        ),
      );
    const ipa = entry.phonetics
      .map(
        (p) =>
          `${p.locale === "en-GB" ? "英 " : p.locale === "en-US" ? "美 " : ""}${p.ipa}`,
      )
      .join("  ·  ");
    this.dictionary.append(node("div", "phonetic", ipa || "暂无音标"));
    const play = node("button", "play", "▷ 单词朗读");
    play.onclick = speak;
    this.dictionary.append(play);
    if (entry.compactSenses?.length) {
      const compact = node("section", "compact-meanings");
      compact.setAttribute("aria-label", "简明中文词义");
      for (const sense of entry.compactSenses) {
        const row = node("div", "compact-row");
        row.append(
          node("span", "compact-pos", sense.partOfSpeech),
          node("div", "compact-text", sense.text),
        );
        compact.append(row);
      }
      this.dictionary.append(compact);
    } else {
      this.dictionary.append(
        node("p", "small muted", "简明中文词义暂不可用，以下为英文详细释义"),
      );
    }
    if (entry.provider === "youdao" && !entry.meanings.length) {
      const button = node(
        "button",
        "more",
        entry.detailsStatus === "loading"
          ? "正在加载英文详解…"
          : entry.detailsStatus === "error"
            ? "重试英文详解"
            : "展开英文释义与例句",
      );
      button.disabled = entry.detailsStatus === "loading";
      button.onclick = () => this.onLoadDetails?.();
      this.dictionary.append(button);
      if (entry.detailsError)
        this.dictionary.append(node("p", "small muted", entry.detailsError));
    }
    if (entry.meanings.length)
      this.dictionary.append(
        node("div", "details-heading", "详细释义 · 例句单独标注"),
      );
    const targets = new Map<Definition, HTMLElement>();
    let shown = 0;
    const total = entry.meanings.reduce((n, m) => n + m.definitions.length, 0);
    for (const meaning of entry.meanings)
      for (const definition of meaning.definitions) {
        if (shown++ >= count) continue;
        const block = node("div", "definition");
        block.append(node("span", "pos", meaning.partOfSpeech || "释义"));
        const en = node("div", "meaning-en");
        renderTokens(en, definition.en);
        const zh = node("div", "meaning-zh");
        this.updateDefinition(zh, definition);
        block.append(en, zh);
        if (definition.example)
          block.append(node("div", "example", "例句：" + definition.example));
        targets.set(definition, zh);
        this.dictionary.append(block);
      }
    if (total > count) {
      const button = node(
        "button",
        "more",
        `展开更多释义（还有 ${total - count} 条）`,
      );
      button.onclick = more;
      this.dictionary.append(button);
    }
    const source = node(
      "div",
      "source",
      entry.provider === "youdao" ? "有道词典 · " : "Free Dictionary · ",
    );
    if (entry.sourceUrls[0]) {
      const a = node("a", "", "词条来源");
      a.href = entry.sourceUrls[0];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      source.append(a);
    }
    if (entry.license) {
      source.append(document.createTextNode(" · "));
      const a = node("a", "", entry.license.name);
      a.href = entry.license.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      source.append(a);
    }
    if (entry.detailsSourceUrl) {
      const a = node("a", "", "英文详解来源");
      a.href = entry.detailsSourceUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      source.append(document.createTextNode(" · "), a);
    }
    if (entry.meanings.length)
      source.append(node("div", "", "详细释义下的中文为机器翻译"));
    this.dictionary.append(source);
    this.clamp();
    return targets;
  }
  updateDefinition(target: HTMLElement, definition: Definition) {
    target.className = "meaning-zh";
    if (definition.zh) {
      target.textContent = definition.zh;
    } else {
      target.classList.add("muted");
      target.textContent =
        definition.zhStatus === "loading"
          ? "中文释义翻译中…"
          : definition.zhStatus === "error"
            ? "中文释义暂不可用，英文释义可继续查词"
            : "";
      if (definition.zhStatus === "error") {
        const retry = node("button", "retry", "重试中文释义");
        retry.onclick = () => this.onDefinitionRetry?.(definition);
        target.append(node("br"), retry);
      }
    }
  }
  hide() {
    this.host.remove();
  }
  destroy() {
    this.host.remove();
    this.observer.disconnect();
    window.removeEventListener("resize", this.resize);
  }
}
