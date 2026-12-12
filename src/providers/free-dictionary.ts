import { AppError } from "../shared/errors";
import {
  isRecord,
  type DictionaryEntry,
  type Definition,
} from "../shared/types";
import { wordInput } from "../shared/validation";
import { fetchJson } from "./http";
import { WORD_FORMS } from "./word-forms";
export function parseDictionary(
  data: unknown,
  clickedWord: string,
  baseForm = false,
): DictionaryEntry {
  if (!Array.isArray(data) || !data.length)
    throw new AppError("BAD_RESPONSE", "词典数据格式异常");
  const items = data.filter(isRecord);
  const first = items.find((item) => typeof item.word === "string");
  if (!first) throw new AppError("BAD_RESPONSE", "词典未提供词头");
  const ipa = new Set<string>();
  const meanings: DictionaryEntry["meanings"] = [];
  const urls = new Set<string>();
  for (const item of items) {
    if (typeof item.phonetic === "string" && item.phonetic.trim())
      ipa.add(item.phonetic.trim());
    if (Array.isArray(item.phonetics))
      for (const p of item.phonetics)
        if (isRecord(p) && typeof p.text === "string" && p.text.trim())
          ipa.add(p.text.trim());
    if (Array.isArray(item.sourceUrls))
      for (const u of item.sourceUrls) {
        try {
          if (typeof u === "string" && new URL(u).protocol === "https:")
            urls.add(u);
        } catch {
          /* invalid source */
        }
      }
    if (Array.isArray(item.meanings))
      for (const m of item.meanings) {
        if (!isRecord(m) || !Array.isArray(m.definitions)) continue;
        const definitions: Definition[] = m.definitions
          .flatMap((d: unknown) =>
            isRecord(d) &&
            typeof d.definition === "string" &&
            d.definition.trim()
              ? [
                  {
                    en: d.definition,
                    zhStatus: "idle" as const,
                    ...(typeof d.example === "string"
                      ? { example: d.example }
                      : {}),
                  },
                ]
              : [],
          )
          .slice(0, 12);
        if (definitions.length)
          meanings.push({
            partOfSpeech:
              typeof m.partOfSpeech === "string" ? m.partOfSpeech : "",
            definitions,
          });
      }
  }
  if (!meanings.length)
    throw new AppError("BAD_RESPONSE", "词典未提供有效释义");
  let license: DictionaryEntry["license"];
  if (
    isRecord(first.license) &&
    typeof first.license.name === "string" &&
    typeof first.license.url === "string"
  ) {
    try {
      if (new URL(first.license.url).protocol === "https:")
        license = { name: first.license.name, url: first.license.url };
    } catch {
      /* invalid license URL */
    }
  }
  return {
    clickedWord,
    headword: first.word as string,
    matchedAs: baseForm ? "base-form" : "exact",
    phonetics: [...ipa].map((ipa) => ({ ipa })),
    meanings: meanings.slice(0, 8),
    provider: "free-dictionary",
    sourceUrls: [...urls],
    ...(license ? { license } : {}),
  };
}
export async function lookup(
  word: string,
  signal: AbortSignal,
): Promise<DictionaryEntry> {
  const original = wordInput(word);
  const query = original.toLowerCase().replaceAll("’", "'");
  const get = (q: string) =>
    fetchJson(
      new URL(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(q)}`,
      ),
      signal,
    );
  try {
    const exact = parseDictionary(await get(query), original);
    if (!exact.phonetics.length && WORD_FORMS[query]) {
      try {
        return parseDictionary(await get(WORD_FORMS[query]), original, true);
      } catch (error) {
        if (signal.aborted) throw error;
        return exact;
      }
    }
    return exact;
  } catch (e) {
    if (
      !(e instanceof AppError) ||
      e.code !== "NOT_FOUND" ||
      !WORD_FORMS[query]
    )
      throw e;
    return parseDictionary(await get(WORD_FORMS[query]), original, true);
  }
}
