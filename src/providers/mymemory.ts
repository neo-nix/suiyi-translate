import { AppError } from "../shared/errors";
import { isRecord, type TranslationResult } from "../shared/types";
import { textInput } from "../shared/validation";
import { fetchJson } from "./http";

// The anonymous free API accepts at most 500 UTF-8 bytes per query.
export function translationChunks(raw: string): string[] {
  const text = textInput(raw, 2000);
  const chunks: string[] = [];
  let rest = text;
  const encoder = new TextEncoder();
  while (encoder.encode(rest).length > 480) {
    let end = 0,
      bytes = 0,
      boundary = 0;
    for (const char of rest) {
      bytes += encoder.encode(char).length;
      if (bytes > 480) break;
      end += char.length;
      if (/\s/.test(char)) boundary = end;
    }
    const split = boundary > end / 2 ? boundary : end;
    chunks.push(rest.slice(0, split));
    rest = rest.slice(split);
  }
  if (rest) chunks.push(rest);
  return chunks;
}
function decodeText(text: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity: string) => {
      if (!entity.startsWith("#")) return named[entity.toLowerCase()] ?? match;
      const point =
        entity[1].toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16)
          : Number(entity.slice(1));
      return point > 0 &&
        point <= 0x10ffff &&
        !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : match;
    },
  );
}
export function parseMemoryTranslation(data: unknown): string {
  if (!isRecord(data))
    throw new AppError("BAD_RESPONSE", "备用免费翻译返回异常");
  if (
    data.quotaFinished === true ||
    Number(data.responseStatus) === 429 ||
    Number(data.responseStatus) === 403
  )
    throw new AppError("RATE_LIMITED", "备用翻译的免费额度已用完，请稍后再试");
  if (
    Number(data.responseStatus) !== 200 ||
    !isRecord(data.responseData) ||
    typeof data.responseData.translatedText !== "string" ||
    !data.responseData.translatedText.trim()
  )
    throw new AppError("BAD_RESPONSE", "备用免费翻译暂不可用");
  return decodeText(data.responseData.translatedText);
}
export async function translateMemory(
  text: string,
  signal: AbortSignal,
): Promise<TranslationResult> {
  const translations: string[] = [];
  for (const chunk of translationChunks(text)) {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.search = new URLSearchParams({
      q: chunk,
      langpair: "en|zh-CN",
    }).toString();
    translations.push(parseMemoryTranslation(await fetchJson(url, signal)));
  }
  return {
    sourceText: text,
    translatedText: translations.join(""),
    provider: "mymemory",
  };
}
