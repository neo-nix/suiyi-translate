import type { DictionaryEntry, LoadStatus } from "../shared/types";
export class ReadingState {
  sentence = {
    version: 0,
    text: "",
    translated: "",
    status: "idle" as LoadStatus,
    error: "",
  };
  word = {
    sequence: 0,
    clicked: "",
    status: "idle" as LoadStatus,
    entry: undefined as DictionaryEntry | undefined,
    error: "",
  };
  history: DictionaryEntry[] = [];
  historyIndex = -1;
  beginSentence(text: string) {
    this.sentence = {
      version: this.sentence.version + 1,
      text,
      translated: "",
      status: "loading",
      error: "",
    };
    this.word = {
      sequence: this.word.sequence + 1,
      clicked: "",
      status: "idle",
      entry: undefined,
      error: "",
    };
    this.history = [];
    this.historyIndex = -1;
    return this.sentence.version;
  }
  setTranslation(version: number, text: string) {
    if (version !== this.sentence.version) return false;
    this.sentence.translated = text;
    this.sentence.status = "success";
    return true;
  }
  beginWord(word: string) {
    const token = {
      version: this.sentence.version,
      sequence: this.word.sequence + 1,
    };
    this.word = {
      sequence: token.sequence,
      clicked: word,
      status: "loading",
      entry: undefined,
      error: "",
    };
    return token;
  }
  matches(token: { version: number; sequence: number }) {
    return (
      token.version === this.sentence.version &&
      token.sequence === this.word.sequence
    );
  }
  setWord(
    token: { version: number; sequence: number },
    entry: DictionaryEntry,
  ) {
    if (!this.matches(token)) return false;
    this.word.entry = entry;
    this.word.status = "success";
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(entry);
    if (this.history.length > 30) this.history.shift();
    this.historyIndex = this.history.length - 1;
    return true;
  }
  navigate(delta: number) {
    const next = this.historyIndex + delta;
    if (next < 0 || next >= this.history.length) return false;
    this.historyIndex = next;
    const entry = this.history[next];
    this.word = {
      sequence: this.word.sequence + 1,
      clicked: entry.clickedWord,
      status: "success",
      entry,
      error: "",
    };
    return true;
  }
  invalidate() {
    this.sentence.version++;
    this.word.sequence++;
  }
}
