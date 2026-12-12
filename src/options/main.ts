import "./style.css";
import { createClient } from "../shared/messages";
import { apiError } from "../shared/errors";
import type { Settings } from "../shared/types";
import { SpeechPlayback } from "../speech/playback";
const client = createClient();
const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const rate = $<HTMLSelectElement>("rate"),
  theme = $<HTMLSelectElement>("theme"),
  source = $<HTMLSelectElement>("speech-source"),
  status = $("status");
let settings: Settings;
function message(text: string, error = false) {
  status.textContent = text;
  status.className = error ? "error" : "";
}
function render(value: Settings) {
  settings = value;
  rate.value = String(value.speechRate);
  theme.value = value.theme;
  source.value = value.speechSource;
  speech.setSource(value.speechSource);
  rate.disabled = false;
  theme.disabled = false;
  source.disabled = false;
}
async function save() {
  try {
    render(
      await client.send<Settings>("PATCH_SETTINGS", {
        speechRate: Number(rate.value),
        theme: theme.value,
        speechSource: source.value,
      }),
    );
    message("设置已保存");
  } catch (error) {
    if (settings) render(settings);
    message("设置未保存：" + apiError(error).message, true);
  }
}
rate.disabled = true;
theme.disabled = true;
source.disabled = true;
rate.onchange = () => void save();
theme.onchange = () => void save();
source.onchange = () => void save();
$("clear").onclick = () => {
  void client
    .send("CLEAR_CACHE")
    .then(() => message("查询缓存已清理，语速设置已保留"))
    .catch((error) => message(apiError(error).message, true));
};
const speech = new SpeechPlayback((text) => {
  if (text) message(text);
});
$("test-voice").onclick = () => {
  void speech
    .speak(
      "Read a sentence. Understand every word.",
      "en-US",
      settings?.speechRate ?? 0.75,
    )
    .catch((error) => message(apiError(error).message, true));
};
void speech.voices().then((voices) => {
  $("voices").textContent =
    `备用系统语音：英文${voices.some((v) => v.lang.startsWith("en")) ? "可用" : "未安装"} · 中文${voices.some((v) => v.lang.startsWith("zh")) ? "可用" : "未安装"}。Google 语音需要联网，无需账号或密钥。`;
});
void client
  .send<Settings>("GET_SETTINGS")
  .then(render)
  .catch((error) => message(apiError(error).message, true));
window.addEventListener("pagehide", () => speech.destroy());
