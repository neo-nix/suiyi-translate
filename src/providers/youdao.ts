import { AppError } from "../shared/errors";
import { isRecord, type DictionaryEntry } from "../shared/types";
import { wordInput } from "../shared/validation";
import { fetchJson } from "./http";
import { WORD_FORMS } from "./word-forms";
import { lookup as lookupEnglish } from "./free-dictionary";

function wordData(data: unknown): Record<string, unknown> | undefined {
  if (!isRecord(data) || !isRecord(data.ec) || !Array.isArray(data.ec.word))
    return;
  return data.ec.word.find(isRecord);
}
export function parseBilingual(
  data: unknown,
  clickedWord: string,
  baseForm = false,
): DictionaryEntry {
  const word = wordData(data);
  if (!word) throw new AppError("NOT_FOUND", "暂无中英词典条目");
  const phrase =
    isRecord(word["return-phrase"]) && isRecord(word["return-phrase"].l)
      ? word["return-phrase"].l.i
      : undefined;
  const headword = typeof phrase === "string" ? phrase : clickedWord;
  const senses: NonNullable<DictionaryEntry["compactSenses"]> = [];
  if (Array.isArray(word.trs))
    for (const trs of word.trs) {
      if (!isRecord(trs) || !Array.isArray(trs.tr)) continue;
      for (const tr of trs.tr) {
        if (!isRecord(tr) || !isRecord(tr.l)) continue;
        const items = Array.isArray(tr.l.i) ? tr.l.i : [tr.l.i];
        for (const text of items) {
          if (typeof text !== "string" || !/[\u3400-\u9fff]/.test(text))
            continue;
          const match = text.match(
            /^((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|abbr)\.)\s*([\s\S]*)$/i,
          );
          const sense = {
            partOfSpeech: match?.[1] ?? "释义",
            text: match?.[2] ?? text,
          };
          if (
            !senses.some(
              (s) =>
                s.partOfSpeech === sense.partOfSpeech && s.text === sense.text,
            )
          )
            senses.push(sense);
        }
      }
    }
  if (!senses.length) throw new AppError("NOT_FOUND", "暂无简明中文词义");
  const phonetics: DictionaryEntry["phonetics"] = [];
  for (const [field, locale] of [
    ["ukphone", "en-GB"],
    ["usphone", "en-US"],
  ] as const) {
    const phone = word[field];
    if (typeof phone === "string" && phone.trim())
      phonetics.push({ ipa: `/${phone.replace(/^\/|\/$/g, "")}/`, locale });
  }
  return {
    clickedWord,
    headword,
    matchedAs: baseForm ? "base-form" : "exact",
    phonetics,
    compactSenses: senses.slice(0, 12),
    meanings: [],
    detailsStatus: "idle",
    provider: "youdao",
    sourceUrls: [
      `https://dict.youdao.com/w/eng/${encodeURIComponent(headword)}/`,
    ],
  };
}
export async function lookupBilingual(
  word: string,
  signal: AbortSignal,
): Promise<DictionaryEntry> {
  const original = wordInput(word);
  const query = original.toLowerCase().replaceAll("’", "'");
  const get = (q: string) => {
    const url = new URL("https://dict.youdao.com/jsonapi");
    url.searchParams.set("q", q);
    return fetchJson(url, signal);
  };
  const data = await get(query);
  const raw = wordData(data);
  const base =
    raw && typeof raw.prototype === "string"
      ? raw.prototype.toLowerCase()
      : WORD_FORMS[query];
  // "maps" can be an acronym in the exact entry; prefer the verified map inflection.
  // "plumbing" is a noun in its own right and must not be reduced blindly to plumb.
  if (
    base &&
    base !== query &&
    WORD_FORMS[query] === base &&
    original !== original.toUpperCase()
  ) {
    try {
      return parseBilingual(await get(base), original, true);
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  return parseBilingual(data, original);
}
export async function lookupWord(
  word: string,
  signal: AbortSignal,
): Promise<DictionaryEntry> {
  try {
    return await lookupBilingual(word, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    return lookupEnglish(word, signal);
  }
}
