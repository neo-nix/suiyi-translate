import { AppError } from "../shared/errors";
import { textInput } from "../shared/validation";
import { fetchResponse } from "./http";
export function speechChunks(raw: string): string[] {
  let chars = [...textInput(raw, 6000)];
  const chunks: string[] = [];
  while (chars.length > 180) {
    let split = 180;
    for (let i = 179; i >= 70; i--) {
      if (/[.!?。！？\s;；]/.test(chars[i])) {
        split = i + 1;
        break;
      }
    }
    chunks.push(chars.slice(0, split).join(""));
    chars = chars.slice(split);
  }
  if (chars.length) chunks.push(chars.join(""));
  return chunks.filter((c) => c.trim());
}
export function speechUrl(text: string, lang: string): URL {
  const part = textInput(text, 180);
  if (!["en-US", "zh-CN"].includes(lang))
    throw new AppError("INVALID_REQUEST", "不支持的朗读语言");
  const url = new URL("https://translate.google.com/translate_tts");
  url.search = new URLSearchParams({
    ie: "UTF-8",
    client: "tw-ob",
    tl: lang === "en-US" ? "en" : "zh-CN",
    q: part,
  }).toString();
  return url;
}
export async function googleAudio(
  text: string,
  lang: string,
  signal: AbortSignal,
): Promise<Blob> {
  const response = await fetchResponse(speechUrl(text, lang), signal);
  if (
    !(response.headers.get("Content-Type") ?? "")
      .toLowerCase()
      .startsWith("audio/")
  )
    throw new AppError(
      "BAD_RESPONSE",
      "Google 语音返回异常，请稍后再试或在设置中选择系统语音",
    );
  const blob = await response.blob();
  if (!blob.size || blob.size > 1024 * 1024)
    throw new AppError("BAD_RESPONSE", "Google 语音音频异常");
  return blob;
}
