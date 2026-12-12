import { AppError, apiError } from "../shared/errors";
import {
  settingsPatch,
  textInput,
  validateMessage,
  wordInput,
} from "../shared/validation";
import type {
  DictionaryEntry,
  Message,
  Result,
  TranslationResult,
  SpeechRate,
} from "../shared/types";
import { RATES } from "../shared/types";
import { speechCommand } from "./speech";
import { translate } from "../providers/translation";
import { lookup } from "../providers/free-dictionary";
import { lookupWord } from "../providers/youdao";
import { SettingsStore } from "../storage/settings";
import { QueryCache } from "../storage/cache";
import { RequestManager } from "./request-manager";
export const settings = new SettingsStore(chrome.storage.local);
const cache = new QueryCache(chrome.storage.session);
const requests = new RequestManager();
function taskKey(
  sender: chrome.runtime.MessageSender,
  message: Message,
  id = message.requestId,
) {
  return [
    sender.tab?.id ?? "options",
    sender.documentId ?? sender.url ?? "",
    message.panelSessionId,
    id,
  ].join("|");
}
export async function route(
  raw: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<Result<unknown>> {
  let requestId = "";
  try {
    const message = validateMessage(raw);
    requestId = message.requestId;
    if (sender.id !== chrome.runtime.id)
      throw new AppError("INVALID_REQUEST", "不允许的请求来源");
    const isOptions = (sender.url ?? "").startsWith(
      chrome.runtime.getURL("options/"),
    );
    if (
      sender.tab &&
      !isOptions &&
      (sender.frameId !== 0 ||
        !/^https?:/.test(sender.url ?? sender.tab.url ?? ""))
    )
      throw new AppError("INVALID_REQUEST", "此页面不支持划词翻译");
    if (!sender.tab && !isOptions)
      throw new AppError("INVALID_REQUEST", "不允许的请求页面");
    const { type, payload } = message;
    let data: unknown;
    switch (type) {
      case "GET_SETTINGS":
        data = await settings.get();
        break;
      case "PATCH_SETTINGS":
        data = await settings.patch(settingsPatch(payload));
        break;
      case "CLEAR_CACHE":
        await cache.clear();
        data = true;
        break;
      case "SPEAK":
      case "STOP_SPEECH":
      case "SET_SPEECH_RATE": {
        if (
          type !== "STOP_SPEECH" &&
          !RATES.includes(payload.rate as SpeechRate)
        )
          throw new AppError("INVALID_REQUEST", "不支持的语速");
        if (type === "SPEAK") {
          payload.text = textInput(payload.text, 6000);
          if (
            !["en-US", "zh-CN"].includes(payload.lang as string) ||
            typeof payload.playId !== "string" ||
            !/^[\w-]{1,100}$/.test(payload.playId)
          )
            throw new AppError("INVALID_REQUEST", "无效的语音请求");
        }
        data = await speechCommand(
          type,
          {
            key: taskKey(sender, message, "speech"),
            sessionId: message.panelSessionId,
            playId: typeof payload.playId === "string" ? payload.playId : "",
            tabId: sender.tab?.id,
            documentId: sender.documentId,
          },
          payload,
        );
        break;
      }
      case "OPEN_OPTIONS": {
        const url = new URL(chrome.runtime.getURL("options/index.html"));
        await chrome.tabs.create({ url: url.href });
        data = true;
        break;
      }
      case "CANCEL_REQUEST": {
        const id = payload.targetRequestId;
        if (typeof id !== "string" || !/^[\w-]{1,100}$/.test(id))
          throw new AppError("INVALID_REQUEST", "无效的请求编号");
        data = requests.cancel(taskKey(sender, message, id));
        break;
      }
      case "TRANSLATE_SENTENCE":
      case "TRANSLATE_DEFINITION": {
        const text = textInput(
          payload.text,
          type === "TRANSLATE_DEFINITION" ? 500 : 2000,
        );
        const key = "free-translation-v2|en|zh-CN|" + text;
        data = await cache.get<TranslationResult>(key);
        if (!data) {
          data = await requests.submit(
            taskKey(sender, message),
            "free-translation",
            (signal) => translate(text, signal),
          );
          await cache.set(key, data, 86400000);
        }
        break;
      }
      case "LOOKUP_WORD": {
        const word = wordInput(payload.word);
        const key = "bilingual-v2|" + word;
        const cached = await cache.get<DictionaryEntry>(key);
        if (cached) data = { ...cached, clickedWord: word };
        else {
          data = await requests.submit(
            taskKey(sender, message),
            "youdao",
            (signal) => lookupWord(word, signal),
          );
          await cache.set(key, data, 7 * 86400000);
        }
        break;
      }
      case "LOOKUP_WORD_DETAILS": {
        const word = wordInput(payload.word);
        const key = "free-dictionary|" + word.toLowerCase();
        data = await cache.get<DictionaryEntry>(key);
        if (!data) {
          data = await requests.submit(
            taskKey(sender, message),
            "free-dictionary",
            (signal) => lookup(word, signal),
          );
          await cache.set(key, data, 7 * 86400000);
        }
        break;
      }
      default:
        throw new AppError("INVALID_REQUEST", "不支持的操作");
    }
    return { requestId, ok: true, data };
  } catch (error) {
    return { requestId, ok: false, error: apiError(error) };
  }
}
