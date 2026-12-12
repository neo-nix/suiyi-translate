import { AppError } from "../shared/errors";
import type { SpeechOwner, SpeechStatus } from "../speech/google-player";
import type { SpeechRate } from "../shared/types";
const path = "offscreen/index.html";
let creating: Promise<void> | undefined;
let sequence = 0;
let pending:
  { sequence: number; owner: SpeechOwner; rate: SpeechRate } | undefined;
async function exists() {
  return (
    (
      await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [chrome.runtime.getURL(path)],
      })
    ).length > 0
  );
}
async function ensure() {
  if (!creating)
    creating = (async () => {
      if (!(await exists()))
        await chrome.offscreen.createDocument({
          url: path,
          reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
          justification:
            "播放用户主动请求的免费 Google Translate 语音，并保留朗读速度",
        });
    })().finally(() => {
      creating = undefined;
    });
  await creating;
}
export async function speechCommand(
  command: string,
  owner: SpeechOwner,
  payload: Record<string, unknown>,
) {
  let rate = payload.rate as SpeechRate;
  if (command === "SPEAK") {
    const ticket = ++sequence;
    pending = { sequence: ticket, owner, rate };
    await ensure();
    if (pending?.sequence !== ticket) return true;
    rate = pending.rate;
  } else {
    if (pending?.owner.key === owner.key) {
      if (command === "STOP_SPEECH" && pending.owner.playId === owner.playId) {
        pending = undefined;
        sequence++;
      } else if (command === "SET_SPEECH_RATE") pending.rate = rate;
    }
    if (!(await exists())) return true;
  }
  const response = (await chrome.runtime.sendMessage({
    target: "margin-audio",
    command,
    owner,
    text: payload.text,
    lang: payload.lang,
    rate,
  })) as { ok: boolean; error?: { code: string; message: string } };
  if (!response?.ok)
    throw new AppError(
      "PROVIDER_UNAVAILABLE",
      response?.error?.message ?? "Google 语音播放器连接失败，请重试",
    );
  return true;
}
export function relaySpeechStatus(
  message: SpeechStatus & { target?: string },
  sender: chrome.runtime.MessageSender,
) {
  if (
    sender.id !== chrome.runtime.id ||
    sender.url !== chrome.runtime.getURL(path)
  )
    return;
  const event = { ...message, target: "margin-speech-event" };
  const owner = message.owner;
  if (typeof owner?.sessionId !== "string") return;
  if (
    pending?.owner.playId === owner.playId &&
    ["ended", "error"].includes(message.state)
  )
    pending = undefined;
  if (owner.tabId !== undefined)
    void chrome.tabs
      .sendMessage(
        owner.tabId,
        event,
        owner.documentId ? { documentId: owner.documentId } : { frameId: 0 },
      )
      .catch(() => {});
  else void chrome.runtime.sendMessage(event).catch(() => {});
}
