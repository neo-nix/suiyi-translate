import { GooglePlayer, type SpeechOwner } from "../speech/google-player";
import { RATES, type SpeechRate } from "../shared/types";
import { apiError } from "../shared/errors";
import { textInput } from "../shared/validation";
const player = new GooglePlayer((status) => {
  void chrome.runtime
    .sendMessage({ target: "margin-speech-status", ...status })
    .catch(() => {});
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target !== "margin-audio") return;
  if (
    sender.id !== chrome.runtime.id ||
    sender.tab ||
    typeof message.owner?.key !== "string"
  )
    return;
  const owner = message.owner as SpeechOwner;
  void (async () => {
    if (message.command === "STOP_SPEECH") player.stop(owner.key, owner.playId);
    else {
      if (!RATES.includes(message.rate)) throw new Error("无效语速");
      if (message.command === "SET_SPEECH_RATE")
        player.setRate(owner.key, message.rate as SpeechRate);
      else if (message.command === "SPEAK")
        await player.speak(
          owner,
          textInput(message.text, 6000),
          message.lang,
          message.rate,
        );
      else throw new Error("无效语音指令");
    }
    return { ok: true };
  })().then(respond, (error) => respond({ ok: false, error: apiError(error) }));
  return true;
});
