import { AppError } from "../shared/errors";
import { textInput } from "../shared/validation";
import type { TranslationResult } from "../shared/types";
import { fetchJson } from "./http";
export function translationUrl(text: string): URL {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.search = new URLSearchParams({
    client: "gtx",
    sl: "en",
    tl: "zh-CN",
    dt: "t",
    q: textInput(text, 2000),
  }).toString();
  if (new TextEncoder().encode(url.href).length > 8000)
    throw new AppError("TOO_LONG", "内容过长，请缩短选区");
  return url;
}
export function parseTranslation(
  data: unknown,
  sourceText: string,
): TranslationResult {
  if (!Array.isArray(data) || !Array.isArray(data[0]) || !data[0].length)
    throw new AppError("BAD_RESPONSE", "免费翻译服务返回异常");
  const segments = data[0];
  if (
    !segments.every(
      (s: unknown) => Array.isArray(s) && typeof s[0] === "string",
    )
  )
    throw new AppError("BAD_RESPONSE", "免费翻译服务返回异常");
  const translatedText = segments.map((s: string[]) => s[0]).join("");
  if (!translatedText.trim())
    throw new AppError("BAD_RESPONSE", "翻译结果为空，请重试");
  return { sourceText, translatedText, provider: "google-web" };
}
export async function translate(
  text: string,
  signal: AbortSignal,
): Promise<TranslationResult> {
  return parseTranslation(await fetchJson(translationUrl(text), signal), text);
}
