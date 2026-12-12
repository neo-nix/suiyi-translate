import { AppError } from "./errors";
import {
  isRecord,
  RATES,
  type Message,
  type Settings,
  type SpeechRate,
  type Theme,
} from "./types";
const TYPES = new Set([
  "TRANSLATE_SENTENCE",
  "TRANSLATE_DEFINITION",
  "LOOKUP_WORD",
  "LOOKUP_WORD_DETAILS",
  "CANCEL_REQUEST",
  "GET_SETTINGS",
  "PATCH_SETTINGS",
  "CLEAR_CACHE",
  "OPEN_OPTIONS",
  "SPEAK",
  "STOP_SPEECH",
  "SET_SPEECH_RATE",
]);
export function validateMessage(value: unknown): Message {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.panelSessionId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.panelSessionId) ||
    typeof value.type !== "string" ||
    !TYPES.has(value.type) ||
    !isRecord(value.payload)
  )
    throw new AppError("INVALID_REQUEST", "无效的扩展请求");
  return value as unknown as Message;
}
export function textInput(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim())
    throw new AppError("INVALID_REQUEST", "请先选择需要查询的英文");
  const text = value.trim();
  if ([...text].length > max)
    throw new AppError("TOO_LONG", `内容过长，请缩短到 ${max} 个字符以内`);
  return text;
}
export function wordInput(value: unknown): string {
  const word = textInput(value, 64);
  if (
    !/^[\p{L}\p{N}_]+(?:['’\-][\p{L}\p{N}_]+)*$/u.test(word) ||
    !/[a-z]/i.test(word)
  )
    throw new AppError("INVALID_REQUEST", "请选择一个英文单词");
  return word;
}
export function settingsPatch(
  value: Record<string, unknown>,
): Partial<Settings> {
  if (
    Object.keys(value).some(
      (key) => !["speechRate", "theme", "speechSource"].includes(key),
    )
  )
    throw new AppError("INVALID_REQUEST", "不支持的设置字段");
  const patch: Partial<Settings> = {};
  if ("speechSource" in value) {
    if (value.speechSource !== "google" && value.speechSource !== "local")
      throw new AppError("INVALID_REQUEST", "不支持的语音来源");
    patch.speechSource = value.speechSource;
  }
  if ("speechRate" in value) {
    if (!RATES.includes(value.speechRate as SpeechRate))
      throw new AppError("INVALID_REQUEST", "不支持的语速");
    patch.speechRate = value.speechRate as SpeechRate;
  }
  if ("theme" in value) {
    if (!["system", "light", "dark"].includes(value.theme as string))
      throw new AppError("INVALID_REQUEST", "不支持的主题");
    patch.theme = value.theme as Theme;
  }
  return patch;
}
