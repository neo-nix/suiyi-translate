import type { DictionaryEntry } from "../src/shared/types";
export function entry(word = "encapsulate"): DictionaryEntry {
  return {
    clickedWord: word,
    headword: word,
    matchedAs: "exact",
    phonetics: [{ ipa: "/test/" }],
    meanings: [
      {
        partOfSpeech: "verb",
        definitions: [{ en: "To enclose something.", zhStatus: "idle" }],
      },
    ],
    provider: "free-dictionary",
    sourceUrls: [],
  };
}
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
export function memoryStore() {
  const data: Record<string, unknown> = {};
  return {
    data,
    async get(key: string) {
      return structuredClone({ [key]: data[key] });
    },
    async set(value: Record<string, unknown>) {
      Object.assign(data, structuredClone(value));
    },
  };
}
